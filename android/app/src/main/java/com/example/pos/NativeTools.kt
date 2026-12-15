package com.example.pos

import android.content.Intent
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

internal fun today(): String = LocalDate.now(ZoneId.of("Asia/Kolkata")).toString()
internal fun json(vararg args: Pair<String, Any?>) = JSONObject().apply { args.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
internal fun JSONObject.obj(key: String) = optJSONObject(key) ?: JSONObject()
internal fun shareText(context: android.content.Context, text: String) {
    context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))
}

internal data class FieldSpec(val id: String, val label: String, val value: String = "", val numeric: Boolean = false, val choices: Map<String, String> = emptyMap())
internal data class EditSpec(val title: String, val path: String, val method: String = "POST", val fields: List<FieldSpec> = emptyList(), val fixed: JSONObject = JSONObject(), val note: String = "")

@Composable
internal fun Pick(label: String, value: String, choices: Map<String, String>, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box { OutlinedButton(onClick = { open = true }) { Text("$label: ${choices[value] ?: "Choose"}") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            choices.forEach { (key, item) -> DropdownMenuItem(text = { Text(item) }, onClick = { change(key); open = false }) }
        }
    }
}

@Composable
internal fun EditDialog(vm: PosViewModel, edit: EditSpec, close: () -> Unit, commit: ((JSONObject) -> Unit)? = null) {
    val values = remember(edit) { mutableStateMapOf(*edit.fields.map { it.id to it.value }.toTypedArray()) }
    var photoKey by remember(edit) { mutableStateOf("") }
    var scanNote by remember(edit) { mutableStateOf("") }
    var meterReset by remember(edit) { mutableStateOf(false) }
    var reviewedUsage by remember(edit) { mutableStateOf(false) }
    val billPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.scanBill(uri) { guess ->
            listOf("amount", "date", "category", "note").forEach { key -> guess.str(key).takeIf(String::isNotBlank)?.let { values[key] = it } }
            scanNote = guess.str("note").ifBlank { "Review the suggested values before saving." }
        }
    }
    AlertDialog(onDismissRequest = { if (!vm.busy) close() }, title = { Text(edit.title) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DialogError(vm)
            if (edit.note.isNotBlank()) Text(edit.note)
            if (edit.path == "/api/expenses") OutlinedButton({ billPicker.launch("image/*") }, enabled = !vm.busy) { Text("Scan expense bill") }
            if (edit.path == "/api/meters") {
                AttachPhotoButton(vm, photoKey.isNotEmpty()) { photoKey = it }
                if (photoKey.isNotBlank()) OutlinedButton({
                    vm.send("/api/meters/scan", json("photoKey" to photoKey, "kind" to values["kind"])) { data ->
                        val guess = data as JSONObject
                        guess.str("reading").takeIf(String::isNotBlank)?.let { values["reading"] = it }
                        scanNote = guess.str("note").ifBlank { "Check the suggested reading before saving." }
                    }
                }, enabled = !vm.busy) { Text("Read the meter photo") }
                Row { Checkbox(meterReset, { meterReset = it }); Text("This is a replacement or reset meter") }
                if (vm.errorCode == "unusual" || reviewedUsage) Row {
                    Checkbox(reviewedUsage, { reviewedUsage = it }); Text("I checked the unusual reading")
                }
            }
            if (scanNote.isNotBlank()) Text(scanNote)
            edit.fields.forEach { f ->
                val value = values[f.id].orEmpty()
                val change: (String) -> Unit = { next ->
                    values[f.id] = next
                    if (edit.path == "/api/meters") reviewedUsage = false
                }
                if (f.choices.isEmpty()) Entry(f.label, value, change, numeric = f.numeric)
                else Pick(f.label, value, f.choices, change)
            }
        }
    }, confirmButton = {
        TextButton(enabled = !vm.busy, onClick = {
            val payload = JSONObject(edit.fixed.toString())
            values.forEach { (key, value) -> payload.put(key, value.trim()) }
            if (edit.path == "/api/meters") payload.put("photoKey", photoKey).put("reset", meterReset).put("confirmUnusual", reviewedUsage)
            if (commit == null) vm.mutate(edit.path, edit.method, payload) { close() } else commit(payload)
        }) { Text(if (edit.method == "DELETE") "Delete" else if (edit.fields.isEmpty()) "Confirm" else "Save") }
    }, dismissButton = { TextButton(onClick = close, enabled = !vm.busy) { Text("Cancel") } })
}

private fun List<JSONObject>.options(label: String) = associate { it.str("id") to it.str(label) }
private fun options(vararg values: String) = values.associateWith { it.replace('_', ' ').replaceFirstChar { c -> c.uppercase() } }

@Composable
internal fun MoreTools(vm: PosViewModel) {
    val common = listOf("Notifications", "Statements", "Documents", "Devices", "Lookup code", "Account")
    val sections = if (vm.role == "owner") listOf(
        "Workspace" to listOf("Properties", "Tenants", "Invitations", "Unit codes"),
        "Operations" to listOf("Collections", "Expenses", "Recurring expenses", "Meters", "Reports", "Assistant", "Automations", "Backup"),
        "Account and documents" to common,
    ) else if (vm.role == "staff") listOf(
        "Work" to listOf("Properties", "Requests", "Expenses", "Meters", "Lookup code"),
        "Account" to listOf("Notifications", "Devices", "Account"),
    ) else listOf("Your tenancy" to listOf("History", "Lease", "Receipts"), "Account and documents" to common)
    for ((title, items) in sections) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        for (item in items) OutlinedButton({ vm.open(item) }, Modifier.fillMaxWidth()) { Text(item) }
    }
}

@Composable
internal fun ToolContent(vm: PosViewModel) {
    val data = vm.data as? JSONObject ?: JSONObject()
    val context = LocalContext.current
    var edit by remember { mutableStateOf<EditSpec?>(null) }
    var print by remember { mutableStateOf<Pair<String, Printable>?>(null) }
    var invite by remember { mutableStateOf<String?>(null) }
    var qr by remember { mutableStateOf<Pair<String, String>?>(null) }
    fun showDocument(path: String) { vm.fetch(path) { print = path to printable(it as JSONObject) } }
    when (vm.tab) {
        "More" -> MoreTools(vm)
        "Notifications" -> {
            val rows = data.array("items")
            if (rows.isEmpty()) Text("No notifications yet.")
            if (data.optInt("unread") > 0) Button({ vm.submit("/api/notifications/read", JSONObject()) }) { Text("Mark all as read") }
            rows.forEach { item ->
                CardText((if (item.optBoolean("read")) "" else "• ") + item.str("title"), item.str("body"))
                if (!item.optBoolean("read")) TextButton({ vm.submit("/api/notifications/read", json("ids" to JSONArray(listOf(item.optInt("id"))))) }) { Text("Mark read") }
            }
        }
        "Devices" -> {
            val devices = (vm.data as? JSONArray)?.objects().orEmpty()
            devices.forEach { d ->
                CardText(if (d.optBoolean("current")) "This device" else "Signed-in device", listOf(d.str("userAgent"), d.str("location"), d.str("seenAt")).filter(String::isNotBlank).joinToString("\n"))
                if (!d.optBoolean("current") && Regex("[a-f0-9]{16}").matches(d.str("id"))) TextButton({
                    edit = EditSpec("Sign out this device?", "/api/account/sessions/${d.str("id")}", "DELETE")
                }) { Text("Sign out device") }
            }
        }
        "History" -> {
            val ledger = data.array("ledger")
            if (ledger.isEmpty()) Text("No rent history yet.")
            ledger.forEach { row ->
                CardText("${row.str("month")} · ${row.str("unitLabel")}", "Due ${money(row.optLong("amount"))} · Paid ${money(row.optLong("paid"))}\n${row.str("status").replace('_', ' ')}")
                row.array("payments").forEach { payment ->
                    Text("${payment.str("paidOn")} · ${money(payment.optLong("amount"))} · ${payment.str("status")}")
                }
            }
        }
        "Lease" -> {
            val lease = data.optJSONObject("lease")
            if (lease == null) Text("No active or past lease found.") else {
                LeaseSummary(lease)
                val tid = lease.obj("tenancy").optInt("id")
                if (!lease.isNull("settlement")) TextButton({ showDocument("/api/tenancies/$tid/settlement.json") }) { Text("View settlement") }
            }
        }
        "Documents" -> {
            val docs = if (vm.role == "owner") (vm.data as? JSONArray)?.objects().orEmpty() else data.array("agreements")
            if (docs.isEmpty()) Text("No agreements yet.")
            docs.forEach { item ->
                val id = item.optInt("tenancyId")
                CardText(item.str("tenantName").ifBlank { item.str("number") }, "${item.str("propertyName")} ${item.str("unitLabel")}")
                if (vm.role == "owner" && item.isNull("document")) Button({ vm.submit("/api/tenancies/$id/agreement", JSONObject()) }) { Text("Issue agreement") }
                TextButton({ showDocument("/api/tenancies/$id/agreement.json") }) { Text("View agreement") }
            }
        }
        "Statements" -> Statements(data) { showDocument(it) }
        "Expenses", "Recurring expenses" -> {
            val recurring = vm.tab == "Recurring expenses"
            val route = if (recurring) "/api/recurring" else "/api/expenses"
            val properties = data.array("properties").options("name")
            val rows = data.array(if (recurring) "items" else "rows")
            if (rows.isEmpty()) Text(if (recurring) "No recurring expenses." else "No expenses recorded.")
            if (properties.isNotEmpty()) Button({ edit = expenseEdit(route, properties, recurring) }) { Text(if (recurring) "Add recurring expense" else "Record expense") }
            rows.forEach { e ->
                val path = "$route/${e.optInt("id") }"
                CardText("${e.str("category")} · ${money(e.optLong("amount"))}",
                    "${e.str("propertyName")} · ${e.str(if (recurring) "nextDate" else "date")}\n${e.str("note")}")
                if (recurring) {
                    TextButton({ edit = expenseEdit(path, properties, true, e) }) { Text("Edit rule") }
                    TextButton({ vm.mutate(path, "PATCH", json("active" to !e.optBoolean("active"))) }) { Text(if (e.optBoolean("active")) "Pause rule" else "Resume rule") }
                } else if (vm.role == "owner" && !e.optBoolean("approved")) TextButton({ vm.submit("$path/approve", JSONObject()) }) { Text("Approve expense") }
                if (vm.role == "owner" || !e.optBoolean("approved")) TextButton({ edit = EditSpec("Delete this ${if (recurring) "rule" else "expense"}?", path, "DELETE") }) { Text("Delete") }
            }
        }
        "Meters" -> {
            val units = data.array("units").associate { it.str("id") to "${it.str("propertyName")} · ${it.str("label")}" }
            if (units.isNotEmpty()) Button({
                edit = EditSpec("Record meter reading", "/api/meters", fields = listOf(
                    FieldSpec("unitId", "Unit", units.keys.first(), choices = units), FieldSpec("kind", "Meter", "electricity", choices = options("electricity", "water")),
                    FieldSpec("reading", "Reading"), FieldSpec("readOn", "Date (YYYY-MM-DD)", today()),
                ), fixed = json("clientKey" to UUID.randomUUID().toString()))
            }) { Text("Add reading") }
            data.array("readings").forEach { meter ->
                val path = "/api/meters/${meter.optInt("id") }"
                CardText("${meter.str("unitLabel")} · ${meter.str("kind")}", "${meter.str("readOn")} · ${meter.str("reading")}\nUsage ${meter.str("usage")} · ${money(meter.optLong("amount"))}")
                if (vm.role == "owner" && !meter.optBoolean("applied")) TextButton({ edit = EditSpec("Add this meter bill to rent?", "$path/apply") }) { Text("Apply to rent") }
                if (vm.role == "owner") TextButton({ edit = EditSpec("Delete this meter reading?", path, "DELETE", note = "If this reading was applied to rent, the corresponding bill will be removed.") }) { Text("Delete reading") }
            }
        }
        "Assistant" -> {
            var question by remember { mutableStateOf("") }
            var answer by remember { mutableStateOf<JSONObject?>(null) }
            Text(if (data.optBoolean("ai")) "Ask about the records in your workspace." else "Report answers use your workspace totals. AI is not enabled on the server.")
            Entry("Question about your rent, expenses or property", question, { question = it })
            Button({ vm.send("/api/assistant/ask", json("question" to question.trim(), "lang" to vm.me.obj("profile").str("locale"))) { answer = it as JSONObject } }, enabled = !vm.busy && question.trim().length >= 3) { Text("Ask pOS") }
            answer?.let { CardText(if (it.str("source") == "ai") "AI answer" else "Answer from your records", it.str("answer")) }
        }
        "Reports" -> {
            val totals = data.obj("totals")
            CardText(data.str("label").ifBlank { "Property performance" }, "Income ${money(totals.optLong("income"))}\nExpenses ${money(totals.optLong("expenses"))}\nProfit ${money(totals.optLong("profit"))}")
            data.array("months").forEach { row -> CardText(row.str("month"), "Income ${money(row.optLong("income"))} · Expenses ${money(row.optLong("expenses"))}") }
            Button({ showDocument("/api/reports/print.json") }) { Text("View print report") }
        }
        "Automations" -> {
            data.array("flows").forEach { flow ->
                val key = flow.str("key")
                ListItem(headlineContent = { Text(flow.str("title")) }, supportingContent = { Text(flow.str("sub")) }, trailingContent = {
                    Switch(checked = flow.optBoolean("enabled"), enabled = !vm.busy, onCheckedChange = { vm.mutate("/api/automations/$key", "PATCH", json("enabled" to it)) })
                })
            }
            Text("${data.optInt("queued")} reminders queued")
        }
        "Collections" -> {
            val queue = data.array("queue"); val later = data.array("later")
            if (queue.isEmpty()) Text("No collection follow-ups due now.")
            (queue + later).forEach { row ->
                val id = row.optInt("id", row.optInt("chargeId"))
                CardText("${row.str("tenantName")} · ${row.str("month")}", "${money(row.optLong("balance"))} due · ${row.str("reason").replace('_', ' ')}")
                if (id > 0) TextButton({ edit = EditSpec("Add follow-up", "/api/charges/$id/followups", fields = listOf(
                    FieldSpec("kind", "Action", "note", choices = options("note", "promise", "snooze")), FieldSpec("note", "Note"),
                    FieldSpec("promiseOn", "Promise date (YYYY-MM-DD)"), FieldSpec("followUpOn", "Follow-up date (YYYY-MM-DD)"),
                )) }) { Text("Add follow-up") }
            }
        }
        "Invitations" -> data.array("invites").filter { it.str("role") == "tenant" }.forEach { item ->
            val path = "/api/invites/${item.optInt("id") }"
            CardText(item.str("name"), "${item.str("propertyName")} ${item.str("unitLabel")} · ${item.str("state")}")
            if (item.str("state") != "claimed") {
                TextButton({ vm.submit("$path/renew", JSONObject()) { val renewed = it as JSONObject; invite = "Invite code: ${renewed.str("token")}\nPIN: ${renewed.str("pin")}" } }) { Text("Renew invitation") }
                TextButton({ edit = EditSpec("Revoke invitation?", path, "DELETE") }) { Text("Revoke") }
            }
        }
        "Unit codes" -> data.array("units").forEach { unit ->
            CardText(unit.str("label"), unit.str("propertyName"))
            TextButton({ qr = unit.str("label") to "${BuildConfig.BACKEND_URL.trimEnd('/')}/u/${unit.str("code")}" }) { Text("Show QR code") }
        }
        "Lookup code" -> LookupCode(vm)
        "Backup" -> BackupTools(vm, data)
    }
    edit?.let { EditDialog(vm, it, close = { edit = null }) }
    print?.let { (path, document) -> DocumentDialog(vm, path, document) { print = null } }
    invite?.let { value -> AlertDialog(onDismissRequest = { invite = null }, title = { Text("Tenant invitation") }, text = { Text(value) },
        confirmButton = { TextButton({ shareText(context, value) }) { Text("Share privately") } }, dismissButton = { TextButton({ invite = null }) { Text("Close") } }) }
    qr?.let { (name, value) ->
        val bitmap = remember(value) {
            val matrix = QRCodeWriter().encode(value, BarcodeFormat.QR_CODE, 320, 320)
            val pixels = IntArray(320 * 320) { if (matrix[it % 320, it / 320]) android.graphics.Color.BLACK else android.graphics.Color.WHITE }
            Bitmap.createBitmap(pixels, 320, 320, Bitmap.Config.ARGB_8888).asImageBitmap()
        }
        AlertDialog(onDismissRequest = { qr = null }, title = { Text(name) }, text = { Image(bitmap, "QR code for $name") },
            confirmButton = { TextButton({ shareText(context, value) }) { Text("Share link") } }, dismissButton = { TextButton({ qr = null }) { Text("Close") } })
    }
}

private fun expenseEdit(path: String, properties: Map<String, String>, recurring: Boolean, existing: JSONObject? = null): EditSpec = EditSpec(
    title = if (recurring) "Recurring expense" else "Record expense", path = path, method = if (existing == null) "POST" else "PATCH",
    fields = listOf(FieldSpec("propertyId", "Property", existing?.str("propertyId") ?: properties.keys.firstOrNull().orEmpty(), choices = properties),
        FieldSpec("category", "Category", existing?.str("category").orEmpty()), FieldSpec("amount", "Amount (₹)", existing?.str("amount").orEmpty(), numeric = true),
        FieldSpec(if (recurring) "nextDate" else "date", "Date (YYYY-MM-DD)", existing?.str("nextDate") ?: today()), FieldSpec("note", "Note", existing?.str("note").orEmpty()),
    ) + if (recurring) listOf(FieldSpec("frequency", "Repeats", existing?.str("frequency") ?: "monthly", choices = options("monthly", "quarterly", "half_yearly", "yearly"))) else emptyList(),
    fixed = if (recurring) JSONObject() else json("clientKey" to UUID.randomUUID().toString()),
)

@Composable
private fun Statements(data: JSONObject, show: (String) -> Unit) {
    val units = data.array("tenancies").associate { it.str("tenancyId") to "${it.str("tenantName")} · ${it.str("unitLabel")}" }
    if (units.isEmpty()) { Text("No tenancy statements available."); return }
    var tenancy by remember { mutableStateOf("") }
    var period by remember { mutableStateOf("month") }
    var value by remember { mutableStateOf(today().take(7)) }
    Pick("Tenancy", tenancy.ifEmpty { units.keys.first() }, units) { tenancy = it }
    Pick("Period", period, mapOf("month" to "Month", "year" to "Calendar year", "fy" to "Financial year")) { period = it; value = if (it == "month") today().take(7) else today().take(4) }
    Entry(if (period == "month") "Month (YYYY-MM)" else "Year (YYYY)", value, { value = it })
    Button({ show("/api/tenancies/${tenancy.ifEmpty { units.keys.first() }}/statement.json?period=$period&value=${android.net.Uri.encode(value)}") }) { Text("View statement") }
}

@Composable
private fun BackupTools(vm: PosViewModel, data: JSONObject) {
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { if (it != null) vm.saveBackup(it) }
    var restore by remember { mutableStateOf<android.net.Uri?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { restore = it }
    Text("A backup contains private workspace records. Keep the file somewhere secure.")
    if (!data.isNull("lastBackupAt")) Text("Last backup: ${data.str("lastBackupAt")}")
    Button({ save.launch("pOS-backup-${today()}.json") }, enabled = !vm.busy) { Text("Save backup") }
    if (data.optBoolean("canRestore")) OutlinedButton({ pick.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }, enabled = !vm.busy) { Text("Restore a backup") }
    else Text("Restore is available only in an empty workspace.")
    restore?.let { uri -> AlertDialog(onDismissRequest = { restore = null }, title = { Text("Restore this backup?") }, text = { Text("This imports the selected file into your empty workspace.") },
        confirmButton = { TextButton({ restore = null; vm.restoreBackup(uri) }) { Text("Restore") } }, dismissButton = { TextButton({ restore = null }) { Text("Cancel") } }) }
}

@Composable
internal fun LeaseSummary(lease: JSONObject) {
    val t = lease.obj("tenancy")
    CardText("${t.str("propertyName")} · ${t.str("unitLabel")}", "${money(t.optLong("rent"))} per month · Due day ${t.str("dueDay")}\nDeposit ${money(t.optLong("deposit"))}\n${t.str("startDate")} to ${t.str("endDate").ifBlank { "open-ended" }}")
    lease.array("terms").forEach { term -> CardText(term.str("startDate"), "${money(term.optLong("rent"))} · ${term.str("reason")}") }
}

@Composable
private fun LookupCode(vm: PosViewModel) {
    var code by remember { mutableStateOf("") }; var kind by remember { mutableStateOf("verify") }; var result by remember { mutableStateOf<JSONObject?>(null) }
    Pick("Code type", kind, mapOf("verify" to "Receipt", "u" to "Unit")) { kind = it; result = null }
    Entry("Code or link", code, { code = it })
    val value = code.trim().trimEnd('/').substringAfterLast('/')
    Button({ vm.fetch("/api/$kind/$value") { result = it as JSONObject } }, enabled = !vm.busy && value.matches(Regex("[a-zA-Z0-9_.-]{5,150}"))) { Text("Look up") }
    result?.let { item ->
        if (kind == "u") CardText(item.obj("unit").str("label"), item.obj("unit").str("propertyName"))
        else CardText("Receipt verification", "${item.str("number")} · ${item.str("status")}\n${item.str("paidOn")}")
    }
}
