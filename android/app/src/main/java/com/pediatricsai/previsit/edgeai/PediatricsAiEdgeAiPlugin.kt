package com.pediatricsai.previsit.edgeai

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PediatricsAiEdgeAi")
class PediatricsAiEdgeAiPlugin : Plugin() {
	private val engine: LiteRtEngine by lazy {
		StubLiteRtEngine(
			nativeLibraryDir = context.applicationInfo.nativeLibraryDir,
			cacheDir = context.cacheDir.absolutePath
		)
	}

	@PluginMethod
	fun getStatus(call: PluginCall) {
		call.resolve(engine.status.toJsObject())
	}

	@PluginMethod
	fun initialize(call: PluginCall) {
		val options =
			LiteRtOptions(
				call.getString("modelId"),
				call.getString("modelAssetPath"),
				call.getString("preferredBackend") ?: "cpu",
				call.getInt("maxOutputTokens") ?: 512,
				call.getBoolean("enableStreaming") ?: false
			)

		call.resolve(engine.initialize(options).toJsObject())
	}

	@PluginMethod
	fun warmup(call: PluginCall) {
		call.resolve(engine.warmup().toJsObject())
	}

	@PluginMethod
	fun generateReport(call: PluginCall) {
		val inputText = call.getString("inputText")

		if (inputText.isNullOrBlank()) {
			call.reject("inputText is required.")
			return
		}

		call.resolve(
			engine
				.generateReport(
					inputText,
					call.getString("patientContext")
				)
				.toJsObject()
		)
	}

	@PluginMethod
	fun embedText(call: PluginCall) {
		val inputText = call.getString("inputText")

		if (inputText.isNullOrBlank()) {
			call.reject("inputText is required.")
			return
		}

		call.resolve(engine.embedText(inputText).toJsObject())
	}
}
