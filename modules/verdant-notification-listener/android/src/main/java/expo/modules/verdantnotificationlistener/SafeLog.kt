package expo.modules.verdantnotificationlistener

import android.util.Log

internal object SafeLog {
  private const val TAG = "VerdantNotifListener"

  fun i(message: String) {
    // Callers must pass only safe metadata. Never raw notification title/text.
    Log.i(TAG, message)
  }

  fun w(message: String) {
    Log.w(TAG, message)
  }
}
