package com.example.pos

import android.app.Application
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

class PosViewModel(app: Application) : AndroidViewModel(app) {
    private val api = PosApi(app)
    var page by mutableStateOf("loading"); private set
    var tab by mutableStateOf("Home")
    var me by mutableStateOf(JSONObject()); private set
    var data by mutableStateOf<Any>(JSONObject()); private set
    var error by mutableStateOf(""); private set
    var errorCode by mutableStateOf(""); private set
    var notice by mutableStateOf(""); private set
    var pendingPayment by mutableStateOf<JSONObject?>(null); private set
    var busy by mutableStateOf(false); private set
    var loadingTab by mutableStateOf(false); private set
    val role get() = me.optJSONObject("profile")?.optString("role").orEmpty()

    init { refreshSession() }
    fun run(block: suspend () -> Unit) {
        if (busy) return
        viewModelScope.launch {
            busy = true; error = ""; errorCode = ""
            try { block() } catch (e: CancellationException) { throw e }
            catch (e: ApiException) {
                if (e.status == 401 && page != "login") {
                    api.clearSession()
                    page = "login"; me = JSONObject(); data = JSONObject(); tab = "Home"; pendingPayment = null
                }
                error = e.message.orEmpty()
                errorCode = e.code
            } catch (e: java.io.IOException) { error = "Couldn't reach pOS. Check your connection and try again." }
            catch (e: Exception) { error = e.message ?: "Something went wrong. Try again." }
            finally { busy = false }
        }
    }
    fun refreshSession() = run { loadSession() }
    private suspend fun loadSession() {
        try {
            me = api.request("/api/me") as JSONObject
            pendingPayment = api.pendingPayment(me.getJSONObject("user").getString("id"))
            page = if (me.isNull("profile")) "setup" else if (role in listOf("owner", "tenant", "staff")) "ready" else "unsupported"
            if (page == "ready") loadTab()
        } catch (e: ApiException) {
            page = "login"
            if (e.status != 401) throw e
        } catch (e: Exception) { page = "login"; throw e }
    }
    fun login(email: String, password: String, signup: Boolean, name: String, invite: String) = run {
        if (api.signIn(email, password, signup, name, invite)) loadSession()
        else notice = "Check your email to confirm your account, then sign in."
    }
    fun onboard(name: String, phone: String, upi: String, sample: Boolean) = run {
        api.request("/api/onboard", "POST", JSONObject().put("fullName", name).put("phone", phone).put("upiId", upi).put("seed", sample))
        loadSession()
    }
    fun claim(token: String, pin: String) = run {
        val value = token.trim().substringAfterLast('/')
        require(value.matches(Regex("[A-Za-z0-9_-]{8,128}"))) { "Enter the invite link or code." }
        api.request("/api/invites/$value/claim", "POST", JSONObject().put("pin", pin))
        loadSession()
    }
    fun signOut() = run {
        try { api.signOut() } finally { page = "login"; me = JSONObject(); data = JSONObject(); pendingPayment = null; tab = "Home" }
    }
    fun open(name: String) {
        if (busy) return
        tab = name
        data = JSONObject()
        refresh()
    }
    fun refresh() = run { loadTab() }
    private suspend fun loadTab() {
        loadingTab = true
        try {
        val path = when (tab) {
            "Home" -> when (role) {
                "owner" -> "/api/dashboard"
                "staff" -> "/api/requests"
                else -> "/api/tenant/home"
            }
            "Properties" -> "/api/workspace"
            "Tenants" -> "/api/tenants"
            "Rent" -> "/api/ledger"
            "Requests" -> "/api/requests"
            "Receipts" -> "/api/receipts"
            "History" -> "/api/tenant/home"
            "Lease" -> "/api/tenant/lease"
            "Statements" -> "/api/statements"
            "Notifications" -> "/api/notifications"
            "Devices" -> "/api/account/sessions"
            "Expenses" -> "/api/expenses"
            "Recurring expenses" -> "/api/recurring"
            "Meters" -> "/api/meters"
            "Reports" -> "/api/reports"
            "Assistant" -> "/api/assistant"
            "Automations" -> "/api/automations"
            "Collections" -> "/api/collections/round"
            "Invitations" -> "/api/invites"
            "Unit codes" -> "/api/qr"
            "Backup" -> "/api/backup/status"
            "Documents" -> if (role == "owner") "/api/agreements" else "/api/tenant/documents"
            else -> return
        }
        data = api.request(path)
        } finally { loadingTab = false }
    }
    fun submit(path: String, payload: JSONObject, complete: (Any) -> Unit = {}) = run {
        val result = api.request(path, "POST", payload)
        complete(result)
        loadTab()
    }
    fun fetch(path: String, complete: (Any) -> Unit) = run { complete(api.request(path)) }
    fun send(path: String, payload: JSONObject, complete: (Any) -> Unit) = run { complete(api.request(path, "POST", payload)) }
    fun mutate(path: String, method: String, payload: JSONObject = JSONObject(), complete: (Any) -> Unit = {}) = run {
        complete(api.request(path, method, payload))
        loadTab()
    }
    fun refreshProfile(payload: JSONObject) = run {
        api.request("/api/profile", "PATCH", payload)
        loadSession()
        notice = "Profile saved."
    }
    fun changePassword(current: String, next: String, complete: () -> Unit) = run {
        api.changePassword(me.getJSONObject("user").getString("email"), current, next)
        notice = "Password updated. Other pOS sessions were signed out."
        complete()
    }
    fun changeAndFetch(path: String, method: String, payload: JSONObject, read: String, complete: (JSONObject) -> Unit) = run {
        api.request(path, method, payload)
        complete(api.request(read) as JSONObject)
    }
    fun signOutEverywhere() = run {
        api.request("/api/account/signout-all", "POST")
        api.clearSession()
        page = "login"; me = JSONObject(); data = JSONObject(); tab = "Home"; pendingPayment = null
    }
    fun saveBackup(uri: Uri) = run {
        val doc = api.request("/api/backup.json") as JSONObject
        withContext(Dispatchers.IO) {
            val output = getApplication<Application>().contentResolver.openOutputStream(uri, "wt")
                ?: throw java.io.IOException("Could not open the destination.")
            output.use { it.write(doc.toString().toByteArray(Charsets.UTF_8)) }
        }
        notice = "Backup saved."
        loadTab()
    }
    fun restoreBackup(uri: Uri) = run {
        val content = readFile(getApplication(), uri, 15 * 1024 * 1024).toString(Charsets.UTF_8)
        api.request("/api/restore", "POST", JSONObject(content))
        notice = "Workspace restored."
        loadTab()
    }
    fun uploadPhoto(uri: Uri, complete: (String) -> Unit) = run {
        val app = getApplication<Application>()
        val mime = app.contentResolver.getType(uri).orEmpty()
        complete(api.uploadPhoto(readFile(app, uri, 1_200_000), mime))
    }
    fun scanBill(uri: Uri, complete: (JSONObject) -> Unit) = run {
        val app = getApplication<Application>()
        complete(api.scanBill(readFile(app, uri, 1_200_000), app.contentResolver.getType(uri).orEmpty()))
    }
    fun savePdf(uri: Uri, path: String) = run {
        val bytes = api.download(path + (if ('?' in path) "&" else "?") + "format=pdf", "application/pdf", 15_000_000)
        withContext(Dispatchers.IO) {
            val output = getApplication<Application>().contentResolver.openOutputStream(uri, "wt")
                ?: throw java.io.IOException("Could not open the destination.")
            output.use { it.write(bytes) }
        }
        notice = "PDF saved."
    }
    fun loadPhoto(path: String, complete: (android.graphics.Bitmap) -> Unit) = run {
        require(path.startsWith("/api/photos/"))
        val bytes = api.download(path, "image/", 1_200_000)
        val bitmap = withContext(Dispatchers.Default) {
            val opts = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
            require(opts.outWidth > 0 && opts.outHeight > 0) { "Could not open this photo." }
            opts.inJustDecodeBounds = false
            while (maxOf(opts.outWidth, opts.outHeight) / opts.inSampleSize.coerceAtLeast(1) > 1600) {
                opts.inSampleSize = opts.inSampleSize.coerceAtLeast(1) * 2
            }
            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                ?: throw IllegalArgumentException("Could not open this photo.")
        }
        complete(bitmap)
    }
    fun fetchReceipt(paymentId: Int, complete: (JSONObject) -> Unit) = run {
        complete(api.request("/api/payments/$paymentId/receipt.json") as JSONObject)
    }
    fun fetchRequest(id: Int, complete: (JSONObject) -> Unit) = run {
        complete(api.request("/api/requests/$id") as JSONObject)
    }
    fun updateRequest(id: Int, action: String, payload: JSONObject, complete: (JSONObject) -> Unit) = run {
        api.request("/api/requests/$id/$action", "POST", payload)
        complete(api.request("/api/requests/$id") as JSONObject)
    }
    fun submitPayment(tenancyId: Int, payload: JSONObject, complete: () -> Unit) = run {
        check(pendingPayment == null) { "Resolve the previous payment first." }
        val user = me.getJSONObject("user").getString("id")
        val draft = JSONObject().put("tenancyId", tenancyId).put("payload", payload)
        api.savePendingPayment(user, draft)
        pendingPayment = draft
        sendPendingPayment(user, draft)
        complete()
        loadTab()
    }
    fun retryPayment() = run {
        val draft = pendingPayment ?: return@run
        sendPendingPayment(me.getJSONObject("user").getString("id"), draft)
        loadTab()
    }
    private suspend fun sendPendingPayment(user: String, draft: JSONObject) {
        try {
            api.request("/api/tenancies/${draft.getInt("tenancyId")}/payments", "POST", draft.getJSONObject("payload"))
        } catch (e: ApiException) {
            // Validation and conflict responses from this endpoint are returned before a payment is committed.
            if (e.status in listOf(400, 403, 404, 409, 422)) {
                api.clearPendingPayment(user)
                pendingPayment = null
            }
            throw e
        }
        api.clearPendingPayment(user)
        pendingPayment = null
        notice = "Payment submitted. Refresh your rent to see its status."
    }
}
