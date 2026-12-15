package com.example.pos

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.enableEdgeToEdge
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (BuildConfig.DEBUG && BuildConfig.BACKEND_URL.startsWith("http://10.0.2.2:") && android.os.Build.VERSION.SDK_INT >= 37) {
            val permission = "android.permission.ACCESS_LOCAL_NETWORK"
            if (checkSelfPermission(permission) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(arrayOf(permission), 37)
        }
        setContent {
            val colors = if (isSystemInDarkTheme()) darkColorScheme(primary = androidx.compose.ui.graphics.Color(0xFF3D9BFF), background = androidx.compose.ui.graphics.Color.Black, surface = androidx.compose.ui.graphics.Color(0xFF1C1C1E))
                else lightColorScheme(primary = androidx.compose.ui.graphics.Color(0xFF0068D6), background = androidx.compose.ui.graphics.Color(0xFFF2F2F7), surface = androidx.compose.ui.graphics.Color.White)
            MaterialTheme(colorScheme = colors) { Surface(color = MaterialTheme.colorScheme.background) { PosApp() } }
        }
    }
}

@Composable
fun PosApp(vm: PosViewModel = viewModel()) {
    BackHandler(vm.page == "ready" && vm.tab != "Home" && !vm.busy) { vm.open("Home") }
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding()) {
        if (vm.page == "ready") {
            Text("pOS  ·  ${vm.me.optJSONObject("profile")?.optString("fullName").orEmpty()}", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(16.dp))
            val tabs = when (vm.role) {
                "owner" -> listOf("Home", "Rent", "Tenants", "Requests", "More")
                "staff" -> listOf("Home", "Requests", "Properties", "Meters", "More")
                else -> listOf("Home", "History", "Requests", "Receipts", "More")
            }
            androidx.compose.foundation.lazy.LazyRow(contentPadding = PaddingValues(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(tabs.size) { i -> FilterChip(selected = vm.tab == tabs[i], onClick = { vm.open(tabs[i]) }, enabled = !vm.busy, label = { Text(tabs[i]) }) }
            }
        }
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (vm.error.isNotEmpty()) Text(vm.error, color = MaterialTheme.colorScheme.error)
            if (vm.notice.isNotEmpty()) Text(vm.notice, color = MaterialTheme.colorScheme.primary)
            when (vm.page) {
                "loading" -> { CircularProgressIndicator(); Text("Connecting to pOS…") }
                "login" -> Login(vm)
                "setup" -> Setup(vm)
                "ready" -> key(vm.tab) { Content(vm) }
                "unsupported" -> { Heading("This account uses the web app"); Text("This account role is not available on this device."); TextButton({ vm.signOut() }) { Text("Sign out") } }
            }
            if (vm.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        }
    }
}

@Composable
fun Entry(label: String, value: String, onChange: (String) -> Unit, password: Boolean = false, numeric: Boolean = false) {
    OutlinedTextField(value, onChange, Modifier.fillMaxWidth(), label = { Text(label) }, singleLine = true,
        visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = when { password -> KeyboardType.Password; numeric -> KeyboardType.Number; else -> KeyboardType.Text }))
}
@Composable fun Heading(title: String) { Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold) }
@Composable fun CardText(title: String, detail: String) { Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp)) { Text(title, fontWeight = FontWeight.Bold); Text(detail) } } }

@Composable
fun Login(vm: PosViewModel) {
    val context = LocalContext.current
    var signup by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }; var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }; var invite by rememberSaveable { mutableStateOf("") }
    Heading("Welcome to pOS")
    Text("Manage your property and rent in one place.")
    if (signup) Entry("Your name", name, { name = it })
    Entry("Email", email, { email = it })
    Entry("Password", password, { password = it }, password = true)
    Entry("Invite code (optional)", invite, { invite = it.substringAfterLast('/') })
    Button(onClick = { vm.login(email, password, signup, name, invite) }, enabled = !vm.busy, modifier = Modifier.fillMaxWidth()) { Text(if (signup) "Create account" else "Sign in") }
    TextButton(onClick = { signup = !signup }) { Text(if (signup) "Already have an account? Sign in" else "Create an account") }
    if (!signup && BuildConfig.BACKEND_URL.startsWith("https://")) TextButton({
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.BACKEND_URL)))
    }) { Text("Reset password on the pOS website") }
    Text("Tenants: use the invite from your property owner after signing in.", style = MaterialTheme.typography.bodySmall)
}

@Composable
fun Setup(vm: PosViewModel) {
    var name by rememberSaveable { mutableStateOf(vm.me.optJSONObject("user")?.optString("name").orEmpty()) }
    var phone by rememberSaveable { mutableStateOf("") }; var upi by rememberSaveable { mutableStateOf("") }
    var token by rememberSaveable { mutableStateOf("") }; var pin by rememberSaveable { mutableStateOf("") }
    var joining by rememberSaveable { mutableStateOf(false) }
    Heading(if (joining) "Join your property" else "Set up your workspace")
    if (joining) {
        Entry("Invite link or code", token, { token = it }); Entry("Invite PIN", pin, { pin = it }, numeric = true)
        Button(onClick = { vm.claim(token, pin) }, enabled = !vm.busy) { Text("Join") }
    } else {
        Entry("Full name", name, { name = it }); Entry("Phone (optional)", phone, { phone = it }); Entry("UPI ID (optional)", upi, { upi = it })
        Button(onClick = { vm.onboard(name, phone, upi, false) }, enabled = !vm.busy) { Text("Create workspace") }
    }
    TextButton(onClick = { joining = !joining }) { Text(if (joining) "Set up as an owner" else "I have an invite") }
    TextButton(onClick = { vm.signOut() }) { Text("Sign out") }
}

internal fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
internal fun JSONObject.array(key: String): List<JSONObject> = optJSONArray(key)?.objects().orEmpty()
internal fun JSONObject.str(key: String) = optString(key, "").takeUnless { it == "null" }.orEmpty()
internal fun money(n: Long) = "₹" + java.text.NumberFormat.getIntegerInstance(java.util.Locale.forLanguageTag("en-IN")).format(n)
internal fun money(n: Int) = money(n.toLong())

@Composable
fun Content(vm: PosViewModel) {
    var payment by remember { mutableStateOf<JSONObject?>(null) }
    var addRequest by remember { mutableStateOf(false) }
    var addProperty by remember { mutableStateOf(false) }
    var addUnit by remember { mutableStateOf<JSONObject?>(null) }
    var addTenant by remember { mutableStateOf<JSONObject?>(null) }
    var receipt by remember { mutableStateOf<JSONObject?>(null) }
    var requestDetail by remember { mutableStateOf<JSONObject?>(null) }
    var inviteTenant by remember { mutableStateOf<JSONObject?>(null) }
    var tenantDetail by remember { mutableStateOf<JSONObject?>(null) }
    var edit by remember { mutableStateOf<EditSpec?>(null) }
    Heading(vm.tab)
    if (vm.pendingPayment != null) {
        CardText("Payment needs attention", "A payment was interrupted. Retry the saved payment to find out whether it was recorded.")
        Button(onClick = { vm.retryPayment() }, enabled = !vm.busy) { Text("Retry saved payment") }
    }
    if (vm.tab !in listOf("Account", "More", "Lookup code")) TextButton(onClick = { vm.refresh() }, enabled = !vm.busy) { Text("Refresh") }
    if (vm.loadingTab) { Text("Loading…"); return }
    when (vm.tab) {
        "Home" -> {
            val home = vm.data as? JSONObject ?: JSONObject()
            if (vm.role == "owner") {
                CardText("This month", "Collected ${money(home.optInt("collected"))} of ${money(home.optInt("due"))}\nOutstanding ${money(home.optInt("outstanding"))}")
                CardText("Your property", "${home.optInt("occupied")} of ${home.optInt("totalUnits")} units occupied\n${home.optInt("openRequestCount")} open requests")
                if (!home.optBoolean("hasProperties")) Button({ vm.open("Properties") }) { Text("Set up a property") }
            } else if (vm.role == "staff") {
                val requests = (vm.data as? JSONArray)?.objects().orEmpty().filter { it.str("status") != "done" }
                CardText("Today", "${requests.size} open requests · ${requests.count { it.str("priority") == "high" }} urgent")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton({ vm.open("Expenses") }) { Text("Log expense") }
                    OutlinedButton({ vm.open("Meters") }) { Text("Read meter") }
                }
                requests.take(5).forEach { request ->
                    CardText(request.str("title"), "${request.str("unitLabel")} · ${request.str("status").replace('_', ' ')}")
                    TextButton({ requestDetail = request }) { Text("Open request") }
                }
            } else {
                val prop = home.optJSONObject("property"); val unit = home.optJSONObject("unit")
                CardText(prop?.str("name").orEmpty().ifEmpty { "Your home" }, "Unit ${unit?.str("label").orEmpty()}\nOwner: ${home.optJSONObject("payee")?.str("name").orEmpty()}")
                val outstanding = home.array("outstanding")
                if (outstanding.isEmpty()) Text("No rent currently due.")
                outstanding.forEach { c ->
                    CardText("${c.str("month")} · ${money(c.optInt("balance"))}", "Due ${c.str("dueDate")} · ${c.str("status")}")
                }
                val groups = outstanding.filter { it.optInt("tenancyId") > 0 }.groupBy { it.optInt("tenancyId") }
                if (vm.pendingPayment == null) groups.forEach { (id, charges) ->
                    Button(onClick = {
                        payment = json("tenancyId" to id, "balance" to charges.sumOf { it.optLong("balance") }, "payee" to home.optJSONObject("payee"))
                    }) { Text("Pay rent · ${charges.first().str("unitLabel")}") }
                }
                if (vm.pendingPayment == null && groups.isEmpty()) home.optJSONObject("tenancy")?.takeIf { it.str("status") == "active" }?.let { tenancy ->
                    OutlinedButton({ payment = json("tenancyId" to tenancy.optInt("id"), "balance" to 0, "payee" to home.optJSONObject("payee")) }) { Text("Pay ahead") }
                }
            }
        }
        "Properties" -> {
            val items = (vm.data as? JSONObject)?.array("properties").orEmpty()
            if (vm.role == "owner") Button(onClick = { addProperty = true }) { Text("Add property") }
            if (items.isEmpty()) Text("No properties yet.")
            items.forEach { p ->
                CardText(p.str("name"), p.str("address") + "\n" + p.array("units").joinToString("\n") { "${it.str("label")} · ${it.optJSONObject("tenancy")?.str("tenantName")?.ifBlank { "Vacant" } ?: "Vacant"}" })
                if (vm.role != "owner") return@forEach
                OutlinedButton(onClick = { addUnit = p }) { Text("Add unit to ${p.str("name")}") }
                val propertyPath = "/api/properties/${p.optInt("id")}"
                TextButton({ edit = EditSpec("Edit property", propertyPath, "PATCH", listOf(FieldSpec("name", "Name", p.str("name")), FieldSpec("address", "Address", p.str("address")))) }) { Text("Edit ${p.str("name")}") }
                if (p.array("units").all { it.isNull("tenancy") }) TextButton({ edit = EditSpec("Delete property?", propertyPath, "DELETE", note = "This removes its units and associated records. Save a backup first if you need a copy.") }) { Text("Delete property") }
                p.array("units").forEach { unit ->
                    val path = "/api/units/${unit.optInt("id")}"
                    if (unit.isNull("tenancy")) TextButton(onClick = { addTenant = unit }) { Text("Add tenant to ${unit.str("label")}") }
                    TextButton({ edit = EditSpec("Edit unit", path, "PATCH", listOf(FieldSpec("label", "Label", unit.str("label")), FieldSpec("type", "Type", unit.str("type")), FieldSpec("baseRent", "Typical rent (₹)", unit.str("baseRent"), numeric = true))) }) { Text("Edit ${unit.str("label")}") }
                    if (unit.isNull("tenancy")) TextButton({ edit = EditSpec("Delete unit?", path, "DELETE", note = "This removes the unit and its associated records.") }) { Text("Delete ${unit.str("label")}") }
                }
            }
        }
        "Tenants" -> {
            val items = (vm.data as? JSONArray)?.objects().orEmpty()
            if (items.isEmpty()) Text("Add tenants from an empty unit in Properties.")
            items.forEach { t ->
                CardText(t.str("fullName"), "${t.str("propertyName")} · ${t.str("unitLabel")}\nBalance ${money(t.optInt("balance"))}")
                OutlinedButton({ tenantDetail = t }) { Text("Tenant details") }
                if (!t.optBoolean("linked")) OutlinedButton(onClick = { inviteTenant = t }) { Text("Invite ${t.str("fullName")}") }
            }
        }
        "Rent" -> {
            val ledger = vm.data as? JSONObject ?: JSONObject()
            val rows = ledger.array("rows")
            var month by rememberSaveable { mutableStateOf("") }
            var state by rememberSaveable { mutableStateOf("") }
            val months = ledger.optJSONArray("months")
            if (months != null && months.length() > 0) Pick("Month", month,
                mapOf("" to "All months") + (0 until months.length()).associate { months.getString(it) to months.getString(it) }) { month = it }
            Pick("Status", state, mapOf("" to "All", "due" to "Due", "partial" to "Partial", "overdue" to "Overdue", "awaiting" to "Awaiting confirmation", "paid" to "Paid")) { state = it }
            val filtered = rows.filter { (month.isEmpty() || it.str("month") == month) && (state.isEmpty() || it.str("status") == state) }
            if (filtered.isEmpty()) Text("No rent entries match these filters.")
            val shownBatches = mutableSetOf<Int>()
            filtered.forEach { c ->
                CardText("${c.str("tenantName")} · ${c.str("month")}", "${c.str("unitLabel")} · Due ${money(c.optLong("balance"))} · ${c.str("status")}")
                if (c.optLong("balance") > 0 && vm.pendingPayment == null) OutlinedButton(onClick = { payment = c }) { Text("Record payment") }
                c.array("payments").forEach { entry ->
                    val batchId = entry.optInt("batchId")
                    if (batchId == 0 || shownBatches.add(batchId)) {
                        val path = "/api/payments/${entry.optInt("id")}"
                        val amount = entry.optJSONObject("batch")?.optLong("amount") ?: entry.optLong("amount")
                        Text("${money(amount)} · ${entry.str("status")} · ${entry.str("utr")}")
                        if (entry.str("status") == "pending") {
                            Row {
                                TextButton({ edit = EditSpec("Confirm receipt of ${money(amount)}?", "$path/confirm", note = "Check the payment reached your account before confirming.") }) { Text("Confirm") }
                                TextButton({ edit = EditSpec("Mark this payment as not received?", "$path/reject") }) { Text("Not received") }
                            }
                        } else if (entry.str("status") == "confirmed") {
                            TextButton({ vm.submit("$path/receipt", JSONObject()) { receipt = json("number" to (it as JSONObject).str("number"), "paymentId" to entry.optInt("id")) } }) { Text("Open receipt") }
                            TextButton({ edit = EditSpec("Void payment", "$path/void", fields = listOf(FieldSpec("reason", "Reason")), note = "Voiding updates the ledger and marks the receipt void.") }) { Text("Void payment") }
                        }
                    }
                }
            }
        }
        "Requests" -> {
            Button(onClick = { addRequest = true }) { Text("New request") }
            val items = (vm.data as? JSONArray)?.objects().orEmpty()
            if (items.isEmpty()) Text("No requests yet.")
            items.forEach {
                CardText(it.str("title"), "${it.str("unitLabel")} · ${it.str("status").replace('_', ' ')}")
                OutlinedButton(onClick = { requestDetail = it }) { Text("Open request") }
            }
        }
        "Receipts" -> {
            val items = (vm.data as? JSONArray)?.objects().orEmpty()
            if (items.isEmpty()) Text("No receipts yet.")
            items.forEach {
                CardText(it.str("number"), "${it.str("tenantName")} · ${money(it.optInt("amount"))}\n${it.str("paidOn")}${if (it.optBoolean("voided")) " · VOID" else ""}")
                OutlinedButton(onClick = { receipt = it }) { Text("View receipt") }
            }
        }
        "Account" -> AccountTools(vm)
        else -> ToolContent(vm)
    }
    tenantDetail?.let { TenantDetails(vm, it) { tenantDetail = null } }
    edit?.let { EditDialog(vm, it, close = { edit = null }) }
    payment?.let { PaymentDialog(vm, it, onDismiss = { payment = null }) }
    if (addRequest) RequestDialog(vm) { addRequest = false }
    if (addProperty) PropertyDialog(vm) { addProperty = false }
    addUnit?.let { UnitDialog(vm, it) { addUnit = null } }
    addTenant?.let { TenantDialog(vm, it) { addTenant = null } }
    receipt?.let { ReceiptDialog(vm, it) { receipt = null } }
    requestDetail?.let { RequestDetailDialog(vm, it) { requestDetail = null; vm.refresh() } }
    inviteTenant?.let { InviteDialog(vm, it) { inviteTenant = null } }
}

@Composable
fun PropertyDialog(vm: PosViewModel, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }; var address by remember { mutableStateOf("") }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Add property") }, text = { Column { DialogError(vm); Entry("Name", name, { name = it }); Entry("Address", address, { address = it }) } },
        confirmButton = { TextButton(onClick = { vm.submit("/api/properties", JSONObject().put("name", name).put("address", address)) { onDismiss() } }, enabled = !vm.busy && name.isNotBlank()) { Text("Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
}
@Composable
fun UnitDialog(vm: PosViewModel, property: JSONObject, onDismiss: () -> Unit) {
    var label by remember { mutableStateOf("") }; var rent by remember { mutableStateOf("") }; var type by remember { mutableStateOf("1BHK") }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Add unit") }, text = { Column {
        DialogError(vm)
        Entry("Unit name", label, { label = it }); Entry("Type", type, { type = it }); Entry("Usual rent (₹)", rent, { rent = it }, numeric = true)
    } }, confirmButton = {
        TextButton(onClick = { vm.submit("/api/units", JSONObject().put("propertyId", property.optInt("id")).put("label", label).put("type", type).put("baseRent", rent)) { onDismiss() } }, enabled = !vm.busy && label.isNotBlank()) { Text("Save") }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
}
@Composable
fun TenantDialog(vm: PosViewModel, unit: JSONObject, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }; var phone by remember { mutableStateOf("") }
    var rent by remember { mutableStateOf(unit.optInt("baseRent").takeIf { it > 0 }?.toString().orEmpty()) }
    var start by remember { mutableStateOf(java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata")).toString()) }
    var due by remember { mutableStateOf("5") }; val key = remember { UUID.randomUUID().toString() }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Add tenant to ${unit.str("label")}") }, text = { Column(Modifier.verticalScroll(rememberScrollState())) {
        DialogError(vm)
        Entry("Full name", name, { name = it }); Entry("Phone (optional)", phone, { phone = it })
        Entry("Monthly rent (₹)", rent, { rent = it }, numeric = true); Entry("Start date (YYYY-MM-DD)", start, { start = it })
        Entry("Due day (1–28)", due, { due = it }, numeric = true)
    } }, confirmButton = {
        TextButton(onClick = { vm.submit("/api/tenants", JSONObject().put("unitId", unit.optInt("id")).put("fullName", name).put("phone", phone).put("rent", rent).put("startDate", start).put("dueDay", due).put("clientKey", key)) { onDismiss() } }, enabled = !vm.busy && name.isNotBlank()) { Text("Save") }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
}
@Composable
fun ReceiptDialog(vm: PosViewModel, summary: JSONObject, onDismiss: () -> Unit) {
    var detail by remember { mutableStateOf<JSONObject?>(null) }
    LaunchedEffect(summary.optInt("paymentId")) { vm.fetchReceipt(summary.optInt("paymentId")) { detail = it } }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Receipt ${summary.str("number")}") }, text = {
        val doc = detail
        if (doc == null) Text(vm.error.ifEmpty { "Loading receipt…" }) else Text("${if (doc.optBoolean("voided")) "VOID\n" else ""}Received ${money(doc.optInt("amount"))} from ${doc.str("tenantName")}\n${doc.str("propertyName")} · ${doc.str("unitLabel")}\nPaid on ${doc.str("paidOn")} by ${doc.str("method")}\nReference: ${doc.str("utr")}\nOwner: ${doc.str("ownerName")}")
    }, confirmButton = {
        detail?.let { SavePdfButton(vm, "/api/payments/${summary.optInt("paymentId")}/receipt.json", printable(it).filename) }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } })
}
@Composable
fun RequestDetailDialog(vm: PosViewModel, summary: JSONObject, onDismiss: () -> Unit) {
    val id = summary.optInt("id")
    var detail by remember { mutableStateOf<JSONObject?>(null) }
    var comment by remember { mutableStateOf("") }
    var summaryReply by remember { mutableStateOf<JSONObject?>(null) }
    var photoKey by remember { mutableStateOf("") }
    var image by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    var key by remember { mutableStateOf(UUID.randomUUID().toString()) }
    LaunchedEffect(id) { vm.fetchRequest(id) { detail = it } }
    AlertDialog(onDismissRequest = onDismiss, title = { Text(summary.str("title")) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DialogError(vm)
            val value = detail
            if (value == null) Text("Loading request…") else {
                val request = value.optJSONObject("request") ?: JSONObject()
                Text("${request.str("description")}\nStatus: ${request.str("status").replace('_', ' ')}")
                request.optJSONArray("photos")?.let { photos ->
                    for (idx in 0 until photos.length()) TextButton({ vm.loadPhoto(photos.getString(idx)) { image = it } }) { Text("View request photo ${idx + 1}") }
                }
                value.array("comments").forEach { item ->
                    CardText(item.str("authorName"), item.str("body"))
                    if (item.str("photo").isNotBlank()) TextButton({ vm.loadPhoto(item.str("photo")) { image = it } }) { Text("View comment photo") }
                }
                if (value.optBoolean("canComment")) {
                    Entry("Comment", comment, { comment = it })
                    AttachPhotoButton(vm, photoKey.isNotEmpty()) { photoKey = it }
                    OutlinedButton(onClick = {
                        vm.updateRequest(id, "comments", json("body" to comment, "clientKey" to key, "photoKey" to photoKey)) {
                            detail = it; comment = ""; photoKey = ""; key = UUID.randomUUID().toString()
                        }
                    }, enabled = !vm.busy && (comment.isNotBlank() || photoKey.isNotBlank())) { Text("Send comment") }
                }
                if (vm.role in listOf("owner", "staff")) TextButton({
                    vm.send("/api/assistant/request/$id", json("lang" to vm.me.obj("profile").str("locale"))) { summaryReply = it as JSONObject }
                }, enabled = !vm.busy) { Text("Summarise request") }
                summaryReply?.let { reply -> CardText(if (reply.str("source") == "ai") "AI summary" else "Request summary", "${reply.str("summary")}\n${reply.str("next")}") }
                if (vm.role in listOf("owner", "staff")) listOf("open", "in_progress", "done").filter { it != request.str("status") }.forEach { status ->
                    TextButton(onClick = {
                        vm.updateRequest(id, "update", JSONObject().put("status", status).put("baseStatus", request.str("status"))) { detail = it }
                    }, enabled = !vm.busy) { Text("Mark ${status.replace('_', ' ')}") }
                }
            }
        }
    }, confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } })
    image?.let { bitmap -> AlertDialog(onDismissRequest = { image = null }, confirmButton = { TextButton({ image = null }) { Text("Close photo") } }, text = { Image(bitmap.asImageBitmap(), "Request photo") }) }
}

@Composable
fun PaymentDialog(vm: PosViewModel, row: JSONObject, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val tenant = vm.role == "tenant"
    val tenancyId = row.optInt("tenancyId")
    var amount by remember { mutableStateOf(row.optLong("balance").takeIf { it > 0 }?.toString().orEmpty()) }
    var method by remember { mutableStateOf("cash") }
    var reference by remember { mutableStateOf("") }
    var paidOn by remember { mutableStateOf(today()) }
    var proofKey by remember { mutableStateOf("") }
    var scanNote by remember { mutableStateOf("") }
    var plan by remember { mutableStateOf<JSONObject?>(null) }
    var previewError by remember { mutableStateOf("") }
    val key = remember { UUID.randomUUID().toString() }
    val payee = row.optJSONObject("payee")
    val canWrite = !vm.busy && vm.pendingPayment == null
    fun preview() {
        val value = amount.toLongOrNull()?.takeIf { it in 1..100_000_000 } ?: return
        vm.fetch("/api/tenancies/$tenancyId/pay-plan?amount=$value") {
            val response = it as JSONObject
            plan = response.optJSONObject("plan")
            previewError = response.str("error")
        }
    }
    AlertDialog(onDismissRequest = { if (!vm.busy) onDismiss() }, title = { Text(if (tenant) "Pay rent" else "Record payment") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DialogError(vm)
            Text(if (tenant) "Pay the owner, then report it here. The owner confirms receipt." else "The backend applies payments to the oldest outstanding rent first.")
            Entry("Amount (₹)", amount, { if (canWrite) { amount = it; plan = null; previewError = "" } }, numeric = true)
            if (!tenant) {
                Pick("Payment method", method, mapOf("cash" to "Cash", "bank" to "Bank transfer", "upi" to "UPI")) { if (canWrite) method = it }
                Entry("Paid on (YYYY-MM-DD)", paidOn, { if (canWrite) paidOn = it })
            }
            Entry("UTR (optional)", reference, { if (canWrite) reference = it })
            if (canWrite) AttachPhotoButton(vm, proofKey.isNotEmpty()) { proofKey = it }
            if (proofKey.isNotEmpty() && canWrite) TextButton({
                vm.send("/api/payments/scan", json("photoKey" to proofKey)) { result ->
                    val read = (result as JSONObject).obj("read")
                    read.str("utr").takeIf(String::isNotBlank)?.let { reference = it }
                    scanNote = read.str("note")
                }
            }) { Text("Read screenshot") }
            if (scanNote.isNotBlank()) Text(scanNote)
            if (previewError.isNotBlank()) Text(previewError, color = MaterialTheme.colorScheme.error)
            plan?.array("lines")?.forEach { line -> Text("${line.str("month")}: ${money(line.optLong("applied"))}") }
            OutlinedButton({ preview() }, enabled = canWrite && amount.toLongOrNull()?.let { it in 1..100_000_000 } == true) { Text("Preview payment") }
            val upiId = payee?.str("upiId").orEmpty()
            if (tenant && upiId.isNotBlank() && plan != null) OutlinedButton(onClick = {
                val uri = Uri.parse("upi://pay").buildUpon().appendQueryParameter("pa", upiId)
                    .appendQueryParameter("pn", payee?.str("name")).appendQueryParameter("am", amount.toLong().toString()).appendQueryParameter("cu", "INR").build()
                try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: ActivityNotFoundException) { android.widget.Toast.makeText(context, "No UPI app found", android.widget.Toast.LENGTH_SHORT).show() }
            }, enabled = canWrite) { Text("Open UPI app") }
            if (vm.pendingPayment != null) Text("Close and retry the saved payment to check whether it was recorded.")
        }
    }, confirmButton = {
        TextButton(onClick = {
            val body = json("amount" to amount, "method" to method, "utr" to reference, "paidOn" to paidOn, "proofKey" to proofKey, "clientKey" to key)
            vm.submitPayment(tenancyId, body) { onDismiss() }
        }, enabled = canWrite && plan != null) { Text(if (tenant) "I have paid" else "Record") }
    }, dismissButton = { TextButton(onClick = onDismiss, enabled = !vm.busy) { Text("Close") } })
}

@Composable
fun RequestDialog(vm: PosViewModel, onDismiss: () -> Unit) {
    var title by remember { mutableStateOf("") }; var description by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf("medium") }; var photoKey by remember { mutableStateOf("") }
    var unit by remember { mutableStateOf("") }; var choices by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    val canChooseUnit = vm.role in listOf("owner", "staff")
    val key = remember { UUID.randomUUID().toString() }
    LaunchedEffect(canChooseUnit) {
        if (canChooseUnit) vm.fetch("/api/workspace") { result -> choices = (result as JSONObject).array("properties").flatMap { p ->
            p.array("units").map { u -> u.str("id") to "${p.str("name")} · ${u.str("label")}" }
        }.toMap() }
    }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("New request") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            DialogError(vm); Entry("Problem", title, { title = it }); Entry("Details", description, { description = it })
            if (canChooseUnit && choices.isNotEmpty()) Pick("Unit", unit, choices) { unit = it }
            Pick("Priority", priority, mapOf("low" to "Low", "medium" to "Normal", "high" to "Urgent")) { priority = it }
            AttachPhotoButton(vm, photoKey.isNotBlank()) { photoKey = it }
        }
    }, confirmButton = {
        TextButton(onClick = { vm.submit("/api/requests", json("title" to title, "description" to description, "unitId" to unit,
            "priority" to priority, "photoKeys" to JSONArray(listOfNotNull(photoKey.takeIf(String::isNotBlank))), "clientKey" to key)) { onDismiss() } }, enabled = !vm.busy && title.isNotBlank() && (!canChooseUnit || unit.isNotBlank())) { Text("Send") }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
}

@Composable
fun InviteDialog(vm: PosViewModel, tenant: JSONObject, onDismiss: () -> Unit) {
    val context = LocalContext.current
    var invite by remember { mutableStateOf<JSONObject?>(null) }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Invite ${tenant.str("fullName")}") }, text = {
        Column { DialogError(vm); Text(invite?.let { "Invite code: ${it.str("token")}\nPIN: ${it.str("pin")}\nShare both privately with your tenant." } ?: "Create an invite for this tenant.") }
    }, confirmButton = {
        if (invite == null) TextButton(onClick = { vm.submit("/api/invites", JSONObject().put("role", "tenant").put("tenantId", tenant.optInt("id"))) { invite = it as JSONObject } }, enabled = !vm.busy) { Text("Create") }
        else TextButton(onClick = {
            val text = "Join pOS. Invite code: ${invite!!.str("token")}\nPIN: ${invite!!.str("pin")}"
            context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Share invite"))
        }) { Text("Share") }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } })
}

@Composable
fun DialogError(vm: PosViewModel) {
    if (vm.error.isNotEmpty()) Text(vm.error, color = MaterialTheme.colorScheme.error)
}
