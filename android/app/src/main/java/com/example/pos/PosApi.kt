package com.example.pos

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiException(val status: Int, message: String, val code: String = "") : IOException(message)

/** Session cookies are encrypted with an Android Keystore key and restricted to the configured backend. */
class PosApi(context: Context) {
    private val base = BuildConfig.BACKEND_URL.trimEnd('/').toHttpUrl()
    private val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
    private val prefs = EncryptedSharedPreferences.create(
        context, "pos_session", key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )
    private val cookies = object : CookieJar {
        override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
            if (url.host != base.host || url.port != base.port || url.scheme != base.scheme) return
            cookies.filter { it.name == "__Host-pos_session" || (BuildConfig.DEBUG && it.name == "pos_session") }.forEach {
                prefs.edit().putString("cookie", it.toString()).apply()
            }
        }
        override fun loadForRequest(url: HttpUrl): List<Cookie> {
            if (url.host != base.host || url.port != base.port || url.scheme != base.scheme) return emptyList()
            val cookie = prefs.getString("cookie", null)?.let { Cookie.parse(base, it) } ?: return emptyList()
            return if (cookie.expiresAt > System.currentTimeMillis() && cookie.matches(url)) listOf(cookie) else emptyList()
        }
    }
    private val client = OkHttpClient.Builder().cookieJar(cookies).followRedirects(false).followSslRedirects(false)
        .retryOnConnectionFailure(false).callTimeout(30, TimeUnit.SECONDS).build()
    private val media = "application/json; charset=utf-8".toMediaType()

    suspend fun request(path: String, method: String = "GET", payload: JSONObject? = null): Any = withContext(Dispatchers.IO) {
        val url = base.resolve(path) ?: throw IOException("Invalid server address")
        require(url.host == base.host && url.port == base.port && url.scheme == base.scheme)
        execute(Request.Builder().url(url).header("x-pos-client", "1")
            .method(method, if (method == "GET" || method == "DELETE" && payload == null) null else (payload ?: JSONObject()).toString().toRequestBody(media)).build())
    }

    private fun execute(request: Request): Any {
        client.newCall(request).execute().use { response ->
            val raw = response.body.string()
            val obj = runCatching { JSONObject(raw) }.getOrNull()
            if (!response.isSuccessful) throw ApiException(response.code, listOf("message", "error_description", "msg", "error")
                .firstNotNullOfOrNull { obj?.optString(it)?.takeIf(String::isNotBlank) } ?: "The server returned ${response.code}.", obj?.optString("code").orEmpty())
            return obj ?: runCatching { JSONArray(raw) }.getOrNull()
                ?: if (response.code == 204) JSONObject() else throw IOException("Expected a pOS response.")
        }
    }

    private suspend fun authRequest(path: String, body: JSONObject, method: String = "POST", token: String? = null, grant: String? = null): JSONObject {
        val config = request("/api/auth/config") as JSONObject
        if (!config.optBoolean("configured")) throw IOException("Sign-in is not configured on this server.")
        val auth = config.getString("supabaseUrl").trimEnd('/').toHttpUrl()
        if (auth.scheme != "https" && !(BuildConfig.DEBUG && auth.host == base.host && auth.port == base.port)) throw IOException("Sign-in requires a secure connection.")
        val url = auth.newBuilder().addPathSegments("auth/v1/$path")
            .apply { if (grant != null) addQueryParameter("grant_type", grant) }.build()
        return withContext(Dispatchers.IO) {
            execute(Request.Builder().url(url).header("apikey", config.getString("supabaseAnonKey"))
                .apply { if (token != null) header("Authorization", "Bearer $token") }
                .method(method, body.toString().toRequestBody(media)).build()) as JSONObject
        }
    }

    suspend fun signIn(email: String, password: String, signup: Boolean, name: String, invite: String): Boolean {
        val body = JSONObject().put("email", email.trim()).put("password", password)
        if (signup) body.put("data", JSONObject().put("name", name.trim()))
        val result = authRequest(if (signup) "signup" else "token", body, grant = if (signup) null else "password")
        val access = result.optString("access_token")
        if (access.isBlank()) return false
        request("/api/auth/session", "POST", JSONObject().put("accessToken", access).put("name", name.trim()).put("invite", invite.trim()))
        return true
    }
    suspend fun changePassword(email: String, current: String, next: String) {
        val login = authRequest("token", JSONObject().put("email", email).put("password", current), grant = "password")
        val token = login.getString("access_token")
        authRequest("user", JSONObject().put("password", next), method = "PUT", token = token)
        request("/api/account/password", "POST", JSONObject().put("accessToken", token))
    }

    suspend fun uploadPhoto(bytes: ByteArray, mime: String): String = photoRequest("api/photos", bytes, mime).getString("key")
    suspend fun scanBill(bytes: ByteArray, mime: String): JSONObject = photoRequest("api/expenses/scan", bytes, mime)

    private suspend fun photoRequest(path: String, bytes: ByteArray, mime: String): JSONObject = withContext(Dispatchers.IO) {
        require(bytes.size <= 1_200_000) { "Choose a photo under 1.2 MB." }
        require(mime in setOf("image/jpeg", "image/png", "image/webp")) { "Choose a JPEG, PNG or WebP photo." }
        val form = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("file", "upload.${mime.substringAfter('/')}", bytes.toRequestBody(mime.toMediaType())).build()
        execute(Request.Builder().url(base.newBuilder().addPathSegments(path).build())
            .header("x-pos-client", "1").post(form).build()) as JSONObject
    }
    suspend fun download(path: String, contentType: String, maxBytes: Long): ByteArray = withContext(Dispatchers.IO) {
        val url = base.resolve(path) ?: throw IOException("Invalid server address.")
        require(url.host == base.host && url.port == base.port && url.scheme == base.scheme)
        client.newCall(Request.Builder().url(url).header("x-pos-client", "1").build()).execute().use { response ->
            if (!response.isSuccessful) throw ApiException(response.code, "Could not download this file.")
            val body = response.body
            val type = body.contentType()
            if (type == null || !(type.toString() == contentType || (contentType == "image/" && type.type == "image")))
                throw IOException("Unexpected file type.")
            val source = body.source()
            if (source.request(maxBytes + 1)) throw IOException("This file is too large.")
            source.readByteArray()
        }
    }
    suspend fun signOut() {
        try { request("/api/auth/signout", "POST") } finally { clearSession() }
    }
    fun clearSession() { prefs.edit().remove("cookie").apply() }

    fun pendingPayment(userId: String): JSONObject? = prefs.getString("payment:$userId", null)?.let { JSONObject(it) }
    fun savePendingPayment(userId: String, draft: JSONObject) {
        check(prefs.edit().putString("payment:$userId", draft.toString()).commit()) { "Could not save payment safely on this device." }
    }
    fun clearPendingPayment(userId: String) {
        check(prefs.edit().remove("payment:$userId").commit()) { "Could not clear the saved payment." }
    }
}
