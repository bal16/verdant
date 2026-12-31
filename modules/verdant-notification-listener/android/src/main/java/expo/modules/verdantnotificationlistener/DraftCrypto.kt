package expo.modules.verdantnotificationlistener

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Encrypts persisted draft payloads at rest with an Android Keystore-backed
 * AES-GCM key. Only draft JSON is passed here; allowlist package names remain
 * non-sensitive metadata. Legacy plaintext values (no `enc:v1:` prefix) are
 * accepted on read for prototype migration and re-encrypted on the next save.
 */
internal object DraftCrypto {
  private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
  private const val KEY_ALIAS = "verdant_quick_insert_draft_key_v1"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val PREFIX = "enc:v1:"
  private const val IV_LENGTH_BYTES = 12
  private const val TAG_LENGTH_BITS = 128

  fun encrypt(plaintext: String): String {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
    val iv = cipher.iv
    check(iv.size == IV_LENGTH_BYTES)
    val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
    val ivEncoded = Base64.encodeToString(iv, Base64.NO_WRAP)
    val ciphertextEncoded = Base64.encodeToString(ciphertext, Base64.NO_WRAP)
    return "$PREFIX$ivEncoded:$ciphertextEncoded"
  }

  fun decrypt(stored: String): String {
    if (!stored.startsWith(PREFIX)) return stored
    val body = stored.removePrefix(PREFIX)
    val separator = body.indexOf(':')
    require(separator > 0 && separator < body.length - 1) { "Malformed encrypted draft payload" }
    val iv = Base64.decode(body.substring(0, separator), Base64.NO_WRAP)
    val ciphertext = Base64.decode(body.substring(separator + 1), Base64.NO_WRAP)
    require(iv.size == IV_LENGTH_BYTES) { "Malformed draft IV" }
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(TAG_LENGTH_BITS, iv))
    return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
  }

  private fun getOrCreateKey(): SecretKey {
    val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
    val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
    if (existing != null) return existing

    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
    val spec = KeyGenParameterSpec.Builder(
      KEY_ALIAS,
      KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
    )
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .setRandomizedEncryptionRequired(true)
      .build()
    generator.init(spec)
    return generator.generateKey()
  }
}
