package expo.modules.labeltext

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads the printed text in a photo with ML Kit, on the phone. Only the text leaves this
 * module; the photo is never sent anywhere.
 */
class LabelTextModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LabelText")

    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val image = try {
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (e: Exception) {
        promise.reject("E_IMAGE", "Could not open the photo", e)
        return@AsyncFunction
      }
      val width = image.width.toFloat().coerceAtLeast(1f)
      val height = image.height.toFloat().coerceAtLeast(1f)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { text ->
          val lines = text.textBlocks.flatMap { it.lines }.mapNotNull { line ->
            val box = line.boundingBox ?: return@mapNotNull null
            mapOf(
              "text" to line.text,
              "x" to box.left / width,
              "y" to box.top / height,
              "width" to box.width() / width,
              "height" to box.height() / height,
              "confidence" to (line.confidence ?: 1f),
            )
          }
          promise.resolve(lines)
        }
        .addOnFailureListener { e -> promise.reject("E_MLKIT", e.message ?: "Text recognition failed", e) }
        .addOnCompleteListener { recognizer.close() }
    }
  }
}
