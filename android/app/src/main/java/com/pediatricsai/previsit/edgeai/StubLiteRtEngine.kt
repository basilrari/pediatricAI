package com.pediatricsai.previsit.edgeai

import android.net.Uri
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import java.io.File
import java.io.FileInputStream
import kotlin.math.sqrt

class StubLiteRtEngine(private val nativeLibraryDir: String, private val cacheDir: String) : LiteRtEngine {
	private val voiceNoteClassifyPrefix = "[[VOICE_NOTE_CLASSIFY_JSON]]"
	private var initialized = false
	private var modelLoaded = false
	private var selectedModelId = "gemma-4-E2B-it"
	private var selectedBackend = "cpu"
	private var selectedModelPath: String? = null
	private var modelSizeBytes: Long = 0
	private var runtimeKind = "stub"
	private var engine: Engine? = null
	private var conversation: Conversation? = null

	override fun getStatus(): EdgeAiStatusSnapshot =
		EdgeAiStatusSnapshot(
			"android",
			runtimeKind,
			selectedBackend,
			true,
			initialized,
			modelLoaded,
			listOf("bridge", "config handoff", "warmup", "on-device text generation"),
			listOf(
				"Android bridge is connected.",
				"LiteRT-LM runtime is used when initialization succeeds.",
				"Expected downloaded model: gemma-4-E2B-it.litertlm.",
				if (selectedModelPath != null) "Model path: $selectedModelPath" else "No model file selected yet.",
				if (modelSizeBytes > 0) "Model size: $modelSizeBytes bytes." else "Model size unavailable."
			)
		)

	override fun initialize(options: LiteRtOptions): EdgeAiOperation {
		modelLoaded = false
		selectedModelId = options.modelId ?: selectedModelId
		selectedBackend = options.preferredBackend ?: selectedBackend
		selectedModelPath = options.modelAssetPath

		val file = resolveFile(selectedModelPath)

		if (file == null || !file.exists() || file.length() <= 0L) {
			initialized = false
			modelLoaded = false
			modelSizeBytes = 0
			runtimeKind = "stub"
			closeRuntime()

			return EdgeAiOperation(
				false,
				"Downloaded model file was not found on device.",
				"stub",
				selectedBackend
			)
		}

		return try {
			closeRuntime()

			val backend = resolveBackend(selectedBackend)
			val engineConfig =
				EngineConfig(
					modelPath = file.absolutePath,
					backend = backend,
					cacheDir = cacheDir
				)
			val createdEngine = Engine(engineConfig)
			createdEngine.initialize()
			val createdConversation = createdEngine.createConversation(createConversationConfig())

			engine = createdEngine
			conversation = createdConversation
			initialized = true
			modelLoaded = false
			modelSizeBytes = file.length()
			runtimeKind = "litert"

			EdgeAiOperation(
				true,
				"LiteRT runtime initialized for $selectedModelId with backend $selectedBackend.",
				"litert",
				selectedBackend
			)
		} catch (error: Throwable) {
			initialized = false
			modelLoaded = false
			runtimeKind = "stub"
			closeRuntime()

			EdgeAiOperation(
				false,
				error.message ?: "LiteRT initialization failed.",
				"stub",
				selectedBackend
			)
		}
	}

	override fun warmup(): EdgeAiOperation =
		EdgeAiOperation(
			if (initialized) {
				modelLoaded = validateReadable(selectedModelPath) && tryWarmupInference()
				modelLoaded
			} else {
				false
			},
			if (initialized) {
				if (modelLoaded) {
					"LiteRT model loaded and warmup inference succeeded."
				} else {
					"Model file exists but LiteRT warmup inference failed."
				}
			} else {
				"Initialize the runtime before loading the model."
			},
			if (modelLoaded) "litert" else "stub",
			selectedBackend
		)

	override fun generateReport(inputText: String, patientContext: String?): EdgeAiReport {
		if (!modelLoaded) {
			return EdgeAiReport(
				false,
				"",
				runtimeKind,
				selectedBackend,
				"Model is not loaded yet."
			)
		}

		val prompt =
			if (inputText.startsWith(voiceNoteClassifyPrefix)) {
				inputText.removePrefix(voiceNoteClassifyPrefix).trimStart()
			} else {
				buildString {
					appendLine("You are a pediatric clinical summarization assistant.")
					appendLine("Generate a concise pre-visit report with these headings:")
					appendLine("Chief Concern, Timeline, Relevant History, Risk Flags, Suggested Next Questions.")
					appendLine("Keep language clinician-friendly and factual.")
					appendLine()
					appendLine("Patient Context:")
					appendLine(patientContext ?: "Not provided.")
					appendLine()
					appendLine("Input Notes:")
					appendLine(inputText)
				}
			}

		return try {
			val response = conversation?.sendMessage(prompt)
			val text = response?.toString()?.trim().orEmpty()

			if (text.isBlank()) {
				EdgeAiReport(
					false,
					"",
					"litert",
					selectedBackend,
					"LiteRT returned an empty response."
				)
			} else {
				EdgeAiReport(
					true,
					text,
					"litert",
					selectedBackend,
					"Report generated."
				)
			}
		} catch (error: Throwable) {
			EdgeAiReport(
				false,
				"",
				runtimeKind,
				selectedBackend,
				error.message ?: "LiteRT generation failed."
			)
		}
	}

	override fun embedText(inputText: String): EdgeAiEmbedding {
		val normalized = inputText.trim().lowercase()
		if (normalized.isBlank()) {
			return EdgeAiEmbedding(false, floatArrayOf(), runtimeKind, selectedBackend, "inputText is required.")
		}

		val size = 256
		val vector = FloatArray(size)
		val tokens = normalized.split(Regex("\\s+"))

		for (token in tokens) {
			var hash = 2166136261u
			for (char in token) {
				hash = hash xor char.code.toUInt()
				hash *= 16777619u
			}
			val index = (hash.toInt() and Int.MAX_VALUE) % size
			vector[index] += 1f
		}

		var sumSquares = 0f
		for (value in vector) {
			sumSquares += value * value
		}
		val magnitude = sqrt(sumSquares.toDouble()).toFloat()

		if (magnitude > 0f) {
			for (index in vector.indices) {
				vector[index] = vector[index] / magnitude
			}
		}

		return EdgeAiEmbedding(true, vector, runtimeKind, selectedBackend, "Embedding generated on-device.")
	}

	private fun resolveFile(path: String?): File? {
		if (path.isNullOrBlank()) return null

		return when {
			path.startsWith("file://") -> File(Uri.parse(path).path ?: return null)
			else -> File(path)
		}
	}

	private fun validateReadable(path: String?): Boolean {
		val file = resolveFile(path) ?: return false
		if (!file.exists() || file.length() <= 0L) return false

		return try {
			FileInputStream(file).use { stream ->
				val buffer = ByteArray(4096)
				stream.read(buffer) > 0
			}
		} catch (_: Exception) {
			false
		}
	}

	private fun resolveBackend(backend: String): Backend =
		when (backend.lowercase()) {
			"gpu" -> Backend.GPU()
			"nnapi" -> Backend.NPU(nativeLibraryDir = nativeLibraryDir)
			else -> Backend.CPU()
		}

	private fun createConversationConfig(): ConversationConfig =
		ConversationConfig(
			systemInstruction =
				Contents.of(
					"You are a pediatric clinical assistant. Follow the user's task instructions exactly. " +
						"When the user requests JSON output, return strict valid JSON only without markdown."
				)
		)

	private fun tryWarmupInference(): Boolean {
		return try {
			val response = conversation?.sendMessage("Reply with one word: READY")
			!response?.toString().isNullOrBlank()
		} catch (_: Throwable) {
			false
		}
	}

	private fun closeRuntime() {
		try {
			conversation?.close()
		} catch (_: Throwable) {
		}

		try {
			engine?.close()
		} catch (_: Throwable) {
		}

		conversation = null
		engine = null
	}
}
