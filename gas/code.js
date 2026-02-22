/**
 * Expense Tracker Backend (Google Apps Script)
 * 
 * INSTRUCTIONS:
 * 1. Create a new Google Sheet.
 * 2. Extensions > Apps Script.
 * 3. Paste this code into 'Code.gs'.
 * 4. Run the 'setup' function once to initialize the sheet headers.
 * 5. Deploy > New Deployment > Web App > 
 *    - Execute as: Me
 *    - Who has access: Anyone
 */

const API_KEY = "jinipini0608"; // Change this to something unique!
const SHEET_NAME = "Expenses";

function doGet(e) {
    return handleRequest(e);
}

function doPost(e) {
    return handleRequest(e);
}

function handleRequest(e) {
    const lock = LockService.getScriptLock();
    lock.tryLock(10000);

    try {
        const params = e.parameter;
        const action = params.action;

        // Simple Auth Check
        if (params.apiKey !== API_KEY) {
            return createResponse({ status: "error", message: "Invalid API Key" });
        }

        const ss = SpreadsheetApp.getActiveSpreadsheet();
        let sheet = ss.getSheetByName(SHEET_NAME);
        if (!sheet) {
            sheet = ss.insertSheet(SHEET_NAME);
            setup(); // Auto-setup if missing
        }

        if (action === "read") {
            return readExpenses(sheet);
        } else {
            return createResponse({ status: "error", message: "Unknown action" });
        }

    } catch (err) {
        return createResponse({ status: "error", message: err.toString() });
    } finally {
        lock.releaseLock();
    }
}

function readExpenses(sheet) {
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    let rows = data.slice(1);

    // Map rows to objects
    const expenses = rows.filter(row => row[0] !== "").map(row => {
        let obj = {};
        headers.forEach((header, index) => {
            obj[header] = row[index];
        });
        return obj;
    });

    return createResponse({ status: "success", data: expenses });
}

function setup() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
        sheet = ss.insertSheet(SHEET_NAME);
    }

    // Headers
    const headers = ["id", "vendor", "amount", "date", "method", "category", "cycle", "content", "isDeleted"];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
}

function createResponse(data) {
    return ContentService.createTextOutput(JSON.stringify(data))
        .setMimeType(ContentService.MimeType.JSON);
}
