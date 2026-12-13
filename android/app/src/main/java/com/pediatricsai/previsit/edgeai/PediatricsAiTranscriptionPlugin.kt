package com.pediatricsai.previsit.edgeai

import android.Manifest
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.RecognitionService
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission

@CapacitorPlugin(
	name = "PediatricsAiTranscription",
	permissions = [Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO])]
)
class PediatricsAiTranscriptionPlugin : Plugin(), RecognitionListener {
	private var recognizer: SpeechRecognizer? = null
	private var isListening = false
	private var latestTranscript = ""
	private var pendingPermissionCall: PluginCall? = null
	private var recognitionServices: List<ComponentName> = emptyList()
	private var activeServiceIndex = 0
	private var usingSystemDefaultService = false

	override fun handleOnDestroy() {
		activity.runOnUiThread {
			destroyRecognizer()
			isListening = false
			activeServiceIndex = 0
			usingSystemDefaultService = false
			recognitionServices = emptyList()
		}
		super.handleOnDestroy()
	}

	@PluginMethod
	fun startEnglishTranscription(call: PluginCall) {
		if (!SpeechRecognizer.isRecognitionAvailable(context)) {
			call.reject("Speech recognition is not available on this device.")
			return
		}

		val permissionState = ContextCompat.checkSelfPermission(
			context,
			Manifest.permission.RECORD_AUDIO
		)
		if (permissionState != PackageManager.PERMISSION_GRANTED) {
			pendingPermissionCall = call
			requestPermissionForAlias("microphone", call, "onMicrophonePermissionResult")
			return
		}

		startListening(call)
	}

	@PluginMethod
	fun stopTranscription(call: PluginCall) {
		activity.runOnUiThread {
			isListening = false
			activeServiceIndex = 0
			usingSystemDefaultService = false
			destroyRecognizer()
			publishMicState(false, "stopped")
		}

		val result = JSObject()
		result.put("finalText", latestTranscript)
		call.resolve(result)
	}

	@com.getcapacitor.annotation.PermissionCallback
	private fun onMicrophonePermissionResult(call: PluginCall) {
		val activeCall = pendingPermissionCall ?: call
		pendingPermissionCall = null

		if (getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
			activeCall.reject("Microphone permission was denied.")
			return
		}

		activity.runOnUiThread {
			// Give the activity a brief moment to regain focus after the permission sheet closes.
			activity.window.decorView.postDelayed(
				{ startListening(activeCall) },
				220
			)
		}
	}

	private fun startListening(call: PluginCall) {
		activity.runOnUiThread {
			try {
				latestTranscript = ""
				isListening = true
				loadRecognitionServices()
				activeServiceIndex = 0
				usingSystemDefaultService = recognitionServices.isEmpty()
				if (!startRecognizerForActiveService()) {
					throw IllegalStateException("No speech recognition service could be started.")
				}
				publishMicState(false, "starting")

				val response = JSObject()
				response.put("started", true)
				call.resolve(response)
			} catch (error: Exception) {
				isListening = false
				activeServiceIndex = 0
				usingSystemDefaultService = false
				publishMicState(false, "error")
				call.reject(error.message ?: "Could not start transcription.")
			}
		}
	}

	private fun loadRecognitionServices() {
		val queryIntent = Intent(RecognitionService.SERVICE_INTERFACE)
		val resolved = context.packageManager.queryIntentServices(queryIntent, 0)
		recognitionServices = resolved
			.mapNotNull { resolveInfo ->
				val serviceInfo = resolveInfo.serviceInfo ?: return@mapNotNull null
				val className = if (serviceInfo.name.startsWith(".")) {
					"${serviceInfo.packageName}${serviceInfo.name}"
				} else {
					serviceInfo.name
				}
				ComponentName(serviceInfo.packageName, className)
			}
			.distinctBy { component -> component.flattenToString() }
			.sortedBy { component -> recognitionServiceRank(component) }
	}

	private fun recognitionServiceRank(component: ComponentName): Int {
		return when {
			component.packageName == "com.google.android.tts" -> 0
			component.packageName == "com.google.android.googlequicksearchbox" -> 1
			component.packageName == "com.google.android.as" -> 2
			component.packageName == "com.samsung.android.bixby.agent" -> 3
			else -> 4
		}
	}

	private fun startRecognizerForActiveService(): Boolean {
		val component = if (usingSystemDefaultService) {
			null
		} else {
			recognitionServices.getOrNull(activeServiceIndex)
		}
		return startRecognizer(component)
	}

	private fun startRecognizer(component: ComponentName?): Boolean {
		destroyRecognizer()
		return try {
			recognizer = if (component != null) {
				SpeechRecognizer.createSpeechRecognizer(activity, component)
			} else {
				SpeechRecognizer.createSpeechRecognizer(activity)
			}
			recognizer?.setRecognitionListener(this)
			recognizer?.startListening(buildSpeechIntent())
			true
		} catch (_: Exception) {
			destroyRecognizer()
			false
		}
	}

	private fun destroyRecognizer() {
		try {
			recognizer?.stopListening()
		} catch (_: Exception) {
			// ignore
		}
		try {
			recognizer?.cancel()
		} catch (_: Exception) {
			// ignore
		}
		recognizer?.destroy()
		recognizer = null
	}

	private fun buildSpeechIntent(): Intent {
		return Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
			putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
			putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
			putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
			putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false)
			putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
		}
	}

	private fun restartListening(reason: String): Boolean {
		if (!isListening || recognizer == null) return false
		return try {
			recognizer?.cancel()
			recognizer?.startListening(buildSpeechIntent())
			publishMicState(true, reason)
			true
		} catch (_: Exception) {
			false
		}
	}

	private fun canRetryWithNextService(error: Int): Boolean {
		return error == SpeechRecognizer.ERROR_CLIENT ||
			error == SpeechRecognizer.ERROR_SERVER ||
			error == SpeechRecognizer.ERROR_NETWORK ||
			error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ||
			error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED ||
			error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ||
			error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ||
			error == SpeechRecognizer.ERROR_AUDIO
	}

	private fun retryWithNextService(error: Int): Boolean {
		if (!isListening || !canRetryWithNextService(error)) return false
		if (!usingSystemDefaultService && activeServiceIndex + 1 < recognitionServices.size) {
			activeServiceIndex += 1
			val restarted = startRecognizerForActiveService()
			if (restarted) {
				publishMicState(false, "retrying")
			}
			return restarted
		}
		if (!usingSystemDefaultService) {
			usingSystemDefaultService = true
			val restarted = startRecognizerForActiveService()
			if (restarted) {
				publishMicState(false, "retrying")
			}
			return restarted
		}
		return false
	}

	private fun extractBestText(results: Bundle?): String {
		val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: return ""
		return matches.firstOrNull()?.trim().orEmpty()
	}

	private fun publishTranscript(text: String, isFinal: Boolean) {
		if (text.isBlank()) return
		latestTranscript = text
		val payload = JSObject()
		payload.put("text", text)
		payload.put("isFinal", isFinal)
		notifyListeners("transcriptionResult", payload)
	}

	private fun publishMicState(active: Boolean, reason: String) {
		val payload = JSObject()
		payload.put("active", active)
		payload.put("reason", reason)
		notifyListeners("transcriptionState", payload)
	}

	override fun onReadyForSpeech(params: Bundle?) {
		publishMicState(true, "ready")
	}
	override fun onBeginningOfSpeech() {}
	override fun onRmsChanged(rmsdB: Float) {}
	override fun onBufferReceived(buffer: ByteArray?) {}
	override fun onEndOfSpeech() {}

	override fun onError(error: Int) {
		if (error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_NO_MATCH) {
			if (restartListening("listening")) {
				return
			}
		}
		if (retryWithNextService(error)) {
			return
		}
		if (!isListening) {
			return
		}
		isListening = false
		activeServiceIndex = 0
		usingSystemDefaultService = false
		publishMicState(false, "error")
		val payload = JSObject()
		payload.put("text", "")
		payload.put("isFinal", true)
		payload.put("errorCode", error)
		notifyListeners("transcriptionError", payload)
		destroyRecognizer()
	}

	override fun onResults(results: Bundle?) {
		publishTranscript(extractBestText(results), true)
		if (!restartListening("listening")) {
			isListening = false
			activeServiceIndex = 0
			usingSystemDefaultService = false
			publishMicState(false, "results")
			destroyRecognizer()
		}
	}

	override fun onPartialResults(partialResults: Bundle?) {
		publishTranscript(extractBestText(partialResults), false)
	}

	override fun onEvent(eventType: Int, params: Bundle?) {}
}
