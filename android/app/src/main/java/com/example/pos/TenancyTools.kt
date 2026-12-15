package com.example.pos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONObject

@Composable
internal fun AccountTools(vm: PosViewModel) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val profile = vm.me.obj("profile")
    var name by remember(profile) { mutableStateOf(profile.str("fullName")) }
    var phone by remember(profile) { mutableStateOf(profile.str("phone")) }
    var upi by remember(profile) { mutableStateOf(profile.str("upiId")) }
    var passwords by remember { mutableStateOf(false) }
    var everywhere by remember { mutableStateOf(false) }
    Text(vm.me.obj("user").str("email"))
    Entry("Full name", name, { name = it })
    Entry("Phone", phone, { phone = it })
    if (vm.role == "owner") Entry("UPI ID", upi, { upi = it })
    Button({
        val payload = json("fullName" to name, "phone" to phone)
        if (vm.role == "owner") payload.put("upiId", upi)
        vm.refreshProfile(payload)
    }, enabled = !vm.busy && name.isNotBlank()) { Text("Save profile") }
    TextButton({ passwords = true }) { Text("Change password") }
    TextButton({ vm.open("Devices") }) { Text("Signed-in devices") }
    TextButton({ everywhere = true }) { Text("Sign out everywhere") }
    TextButton({ vm.signOut() }, enabled = !vm.busy) { Text("Sign out") }
    if (BuildConfig.BACKEND_URL.startsWith("https://")) TextButton({
        val url = BuildConfig.BACKEND_URL.trimEnd('/') + "/privacy#delete-account"
        context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)))
    }) { Text("Request account deletion") }
    if (passwords) {
        var current by remember { mutableStateOf("") }; var next by remember { mutableStateOf("") }; var confirm by remember { mutableStateOf("") }
        AlertDialog(onDismissRequest = { if (!vm.busy) passwords = false }, title = { Text("Change password") }, text = {
            Column { DialogError(vm); Entry("Current password", current, { current = it }, password = true)
                Entry("New password", next, { next = it }, password = true); Entry("Confirm new password", confirm, { confirm = it }, password = true) }
        }, confirmButton = { TextButton({ vm.changePassword(current, next) { passwords = false } }, enabled = !vm.busy && current.isNotBlank() && next.length >= 8 && next == confirm) { Text("Change password") } },
            dismissButton = { TextButton({ passwords = false }, enabled = !vm.busy) { Text("Cancel") } })
    }
    if (everywhere) AlertDialog(onDismissRequest = { everywhere = false }, title = { Text("Sign out all devices?") },
        confirmButton = { TextButton({ everywhere = false; vm.signOutEverywhere() }, enabled = !vm.busy) { Text("Sign out everywhere") } },
        dismissButton = { TextButton({ everywhere = false }) { Text("Cancel") } })
}

@Composable
internal fun TenantDetails(vm: PosViewModel, summary: JSONObject, dismiss: () -> Unit) {
    val id = summary.optInt("id")
    val path = "/api/tenants/$id"
    var details by remember { mutableStateOf<JSONObject?>(null) }
    var edit by remember { mutableStateOf<EditSpec?>(null) }
    var lease by remember { mutableStateOf<JSONObject?>(null) }
    var settlement by remember { mutableStateOf<JSONObject?>(null) }
    var document by remember { mutableStateOf<Pair<String, Printable>?>(null) }
    fun load() { vm.fetch(path) { details = it as JSONObject } }
    LaunchedEffect(id) { load() }
    AlertDialog(onDismissRequest = dismiss, title = { Text(summary.str("fullName")) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DialogError(vm)
            val data = details
            if (data == null) Text("Loading tenant…") else {
                val t = data.obj("tenant")
                Text(listOf(t.str("email"), t.str("phone"), t.str("emergencyContact")).filter(String::isNotBlank).joinToString("\n"))
                TextButton({ edit = EditSpec("Edit tenant", path, "PATCH", listOf(
                    FieldSpec("fullName", "Name", t.str("fullName")), FieldSpec("email", "Email", t.str("email")), FieldSpec("phone", "Phone", t.str("phone")),
                    FieldSpec("emergencyContact", "Emergency contact", t.str("emergencyContact")), FieldSpec("idNote", "ID note", t.str("idNote")),
                )) }) { Text("Edit tenant") }
                data.array("tenancies").forEach { item ->
                    val tid = item.optInt("id"); val tpath = "/api/tenancies/$tid"
                    CardText("${item.str("propertyName")} · ${item.str("unitLabel")}", "${money(item.optLong("rent"))} per month · ${item.str("status")}\n${item.str("startDate")} – ${item.str("endDate").ifBlank { "open-ended" }}")
                    TextButton({ vm.fetch("$tpath/lease") { lease = it as JSONObject } }) { Text("View lease and terms") }
                    TextButton({ vm.fetch("$tpath/settlement") { settlement = it as JSONObject } }) { Text("Deposit settlement") }
                    if (item.str("status") == "active") {
                        TextButton({ edit = EditSpec("Renew lease", "$tpath/renew", fields = listOf(
                            FieldSpec("effectiveFrom", "Starts (YYYY-MM-DD)"), FieldSpec("months", "Length in months", "11", numeric = true),
                            FieldSpec("rent", "Rent (₹)", item.str("rent"), numeric = true), FieldSpec("dueDay", "Due day", item.str("dueDay"), numeric = true),
                        )) }) { Text("Renew lease") }
                        TextButton({ edit = EditSpec("Edit current terms", tpath, "PATCH", listOf(
                            FieldSpec("rent", "Monthly rent (₹)", item.str("rent"), numeric = true), FieldSpec("dueDay", "Due day", item.str("dueDay"), numeric = true),
                            FieldSpec("deposit", "Deposit (₹)", item.str("deposit"), numeric = true), FieldSpec("endDate", "Ends (YYYY-MM-DD)", item.str("endDate")),
                        )) }) { Text("Edit terms") }
                        if (item.str("moveOutDate").isNotBlank()) TextButton({ edit = EditSpec("Cancel scheduled move-out?", "$tpath/move-out/cancel") }) { Text("Cancel move-out") }
                        TextButton({ edit = EditSpec("Schedule move-out", "$tpath/end", fields = listOf(FieldSpec("endDate", "Move-out date (YYYY-MM-DD)", today()))) }) { Text("Schedule move-out") }
                    }
                }
            }
        }
    }, confirmButton = { TextButton(dismiss, enabled = !vm.busy) { Text("Close") } })
    edit?.let { spec -> EditDialog(vm, spec, close = { edit = null }, commit = { payload ->
        vm.changeAndFetch(spec.path, spec.method, payload, path) { details = it; edit = null }
    }) }
    lease?.let { value -> AlertDialog(onDismissRequest = { lease = null }, title = { Text("Lease terms") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) { LeaseSummary(value) }
    }, confirmButton = { TextButton({ lease = null }) { Text("Close") } }) }
    settlement?.let { value -> SettlementDialog(vm, value, { settlement = null }, { settlement = it }) { pdfPath ->
        vm.fetch(pdfPath) { document = pdfPath to printable(it as JSONObject) }
    } }
    document?.let { (pdfPath, model) -> DocumentDialog(vm, pdfPath, model) { document = null } }
}

@Composable
private fun SettlementDialog(vm: PosViewModel, data: JSONObject, dismiss: () -> Unit, update: (JSONObject) -> Unit, showPdf: (String) -> Unit) {
    val id = data.obj("tenancy").optInt("id")
    val read = "/api/tenancies/$id/settlement"
    val settlement = data.optJSONObject("settlement")
    val stPath = "/api/settlements/${settlement?.optInt("id") ?: 0}"
    val figures = settlement ?: data.obj("preview")
    var edit by remember { mutableStateOf<EditSpec?>(null) }
    AlertDialog(onDismissRequest = dismiss, title = { Text("Deposit settlement") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            DialogError(vm)
            Text("Deposit ${money(figures.optLong("depositHeld"))}\nRent still due ${money(figures.optLong("outstandingRent"))}\nUtilities ${money(figures.optLong("pendingUtilities"))}")
            if (settlement == null) {
                Button({ edit = EditSpec("Start settlement", read, fields = listOf(FieldSpec("moveOutDate", "Move-out date (YYYY-MM-DD)", data.str("suggestedMoveOut")), FieldSpec("note", "Note")), note = "This also schedules the move-out for an active tenancy.") }) { Text("Start settlement") }
            } else {
                Text("Refund ${money(settlement.optLong("refundAmount"))} · ${settlement.str("status")}")
                val draft = settlement.str("status") == "draft"
                settlement.array("deductions").forEach { item ->
                    Text("${item.str("description")}: ${money(item.optLong("amount"))}")
                    if (draft) TextButton({ edit = EditSpec("Remove deduction?", "$stPath/deductions/${item.optInt("id")}", "DELETE") }) { Text("Remove deduction") }
                }
                if (draft) {
                    TextButton({ edit = EditSpec("Add deduction", "$stPath/deductions", fields = listOf(
                        FieldSpec("kind", "Type", "damage", choices = mapOf("damage" to "Damage", "rent" to "Rent", "utility" to "Utilities", "other" to "Other")),
                        FieldSpec("description", "Description"), FieldSpec("amount", "Amount (₹)", numeric = true),
                    )) }) { Text("Add deduction") }
                    TextButton({ edit = EditSpec("Finalise settlement?", "$stPath/finalize", note = "Finalising locks the deductions and applies the deposit to due charges.") }) { Text("Finalise settlement") }
                } else if (settlement.optLong("refundAmount") > 0 && settlement.str("refundStatus") != "paid") {
                    TextButton({ edit = EditSpec("Record refund", "$stPath/refund", fields = listOf(
                        FieldSpec("method", "Method", "bank", choices = mapOf("bank" to "Bank", "upi" to "UPI", "cash" to "Cash")),
                        FieldSpec("paidOn", "Paid on (YYYY-MM-DD)", today()), FieldSpec("ref", "Reference"),
                    )) }) { Text("Record refund") }
                }
                TextButton({ showPdf("/api/tenancies/$id/settlement.json") }) { Text("View settlement document") }
            }
        }
    }, confirmButton = { TextButton(dismiss, enabled = !vm.busy) { Text("Close") } })
    edit?.let { spec -> EditDialog(vm, spec, close = { edit = null }, commit = { payload ->
        vm.changeAndFetch(spec.path, spec.method, payload, read) { update(it); edit = null }
    }) }
}
