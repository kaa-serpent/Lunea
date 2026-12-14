package app.lunea.mobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class LuneaWidgetPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(LuneaWidgetBridge(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}

class LuneaWidgetBridge(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "LuneaWidgetBridge"

  @ReactMethod
  fun sync(day: Int, total: Int, expiry: Double, promise: Promise) {
    try {
      LuneaWidget.sync(context, day, total, expiry.toLong())
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("WIDGET_SYNC", "Mise à jour du widget impossible.", error)
    }
  }
}
