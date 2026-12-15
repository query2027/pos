package com.example.pos

import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException

internal data class Printable(val filename: String, val title: String, val lines: List<String>)

@Composable
internal fun SavePdfButton(vm: PosViewModel, path: String, filename: String) {
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        if (uri != null) vm.savePdf(uri, path)
    }
    OutlinedButton(onClick = { picker.launch(filename) }, enabled = !vm.busy) { Text("Save full PDF") }
}

internal suspend fun readFile(context: Context, uri: Uri, limit: Int): ByteArray = withContext(Dispatchers.IO) {
    val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(8192)
        while (out.size() <= limit) {
            val count = input.read(buf, 0, minOf(buf.size, limit + 1 - out.size()))
            if (count < 0) break
            out.write(buf, 0, count)
        }
        out.toByteArray() }
        ?: throw IOException("Could not open the selected file.")
    require(bytes.size <= limit) { "The selected file is too large." }
    bytes
}

@Composable
internal fun AttachPhotoButton(vm: PosViewModel, attached: Boolean, onAttached: (String) -> Unit) {
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.uploadPhoto(uri, onAttached)
    }
    OutlinedButton(onClick = { picker.launch("image/*") }, enabled = !vm.busy) {
        Text(if (attached) "Replace attached photo" else "Attach photo (optional)")
    }
}

internal fun printable(model: org.json.JSONObject): Printable {
    val kind = model.str("kind")
    val number = model.str("number")
    val title = when (kind) {
        "receipt" -> "Rent receipt $number"
        "agreement" -> "Rental agreement $number"
        "statement" -> "Rent statement · ${model.str("periodLabel") }"
        "settlement" -> "Deposit settlement $number"
        "report" -> "Property report · ${model.obj("report").str("label") }"
        else -> "pOS document"
    }.trim()
    val lines = buildList {
        fun field(label: String, key: String) { model.str(key).takeIf(String::isNotBlank)?.let { add("$label: $it") } }
        fun amount(label: String, key: String) { if (!model.isNull(key)) add("$label: ${money(model.optLong(key))}") }
        if (model.optBoolean("voided")) { add("VOID"); field("Reason", "voidReason"); field("Voided on", "voidedOn") }
        if (kind == "settlement" && !model.optBoolean("final")) add("DRAFT")
        field("Owner", if (kind == "agreement") "landlord" else "ownerName")
        field("Tenant", "tenantName"); field("Property", "propertyName"); field("Address", "address"); field("Unit", "unitLabel")
        field("From", if (kind == "statement") "from" else "startDate"); field("To", if (kind == "statement") "to" else "endDate")
        field("Issued on", "issuedOn"); field("Paid on", "paidOn"); field("Method", "method"); field("Reference", "utr"); field("Note", "note")
        when (kind) {
            "receipt" -> {
                field("Rent month", "month"); field("Through month", "monthTo"); amount("Amount received", "amount"); amount("Balance", "balance")
                model.array("lines").forEach { add("${it.str("month")}: applied ${money(it.optLong("applied"))}, balance ${money(it.optLong("balance"))}") }
                field("Verify receipt", "verifyUrl")
            }
            "agreement" -> {
                amount("Monthly rent", "rent"); field("Due day each month", "dueDay"); amount("Deposit", "deposit"); field("Place", "place")
                field("Electricity rate", "electricityRate"); field("Water rate", "waterRate")
                add(""); add("Owner signature: ____________________"); add("Tenant signature: ____________________")
            }
            "statement" -> {
                model.array("months").forEach { add("${it.str("month")} · billed ${money(it.optLong("charged"))} · paid ${money(it.optLong("paid"))} · balance ${money(it.optLong("balance"))}") }
            }
            "settlement" -> {
                field("Move-out date", "moveOutDate"); amount("Deposit held", "depositHeld"); amount("Outstanding rent", "outstandingRent")
                amount("Pending utilities", "pendingUtilities"); amount("Advance unused", "advanceUnused"); amount("Deductions", "deductionTotal"); amount("Refund", "refundAmount")
                model.array("deductions").forEach { add("${it.str("description")}: ${money(it.optLong("amount"))}") }
                field("Refund status", "refundStatus")
            }
            "report" -> {
                field("Scope", "scope")
                val report = model.obj("report"); val totals = report.obj("totals")
                add("Period: ${report.str("from")} to ${report.str("to")}")
                for (key in listOf("income", "expenses", "profit", "billed", "collected")) add("${key.replaceFirstChar { it.uppercase() }}: ${money(totals.optLong(key))}")
                report.array("months").forEach { add("${it.str("month")} · income ${money(it.optLong("income"))} · expenses ${money(it.optLong("expenses"))}") }
            }
        }
    }
    val name = model.str("filename").replace(Regex("[^a-zA-Z0-9_.-]"), "-").take(100).ifBlank { "pOS-document.pdf" }
    return Printable(name, title, lines)
}

@Composable
internal fun DocumentDialog(vm: PosViewModel, path: String, document: Printable, dismiss: () -> Unit) {
    androidx.compose.material3.AlertDialog(onDismissRequest = dismiss, title = { Text(document.title) }, text = {
        androidx.compose.foundation.layout.Column(Modifier.verticalScroll(rememberScrollState())) { DialogError(vm); document.lines.forEach { Text(it) } }
    }, confirmButton = { SavePdfButton(vm, path, document.filename) }, dismissButton = { androidx.compose.material3.TextButton(dismiss) { Text("Close") } })
}
