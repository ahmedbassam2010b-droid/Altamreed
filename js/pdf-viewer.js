import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs";

const params = new URLSearchParams(location.search);
const file = params.get("file");
const title = params.get("title") || "ملف تعليمي";
const titleNode = document.getElementById("docTitle");
const status = document.getElementById("status");
const pagesNode = document.getElementById("pages");

titleNode.textContent = title;

function showError(message) {
  status.hidden = false;
  status.className = "error";
  status.textContent = message;
}

async function renderWholeDocument(pdf) {
  pagesNode.replaceChildren();
  status.hidden = false;
  status.className = "status";

  // Render every page in document order so students can scroll through
  // the complete PDF without using next/previous or zoom controls.
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    status.textContent = `جاري عرض صفحات الملف: ${pageNumber} من ${pdf.numPages}`;

    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.className = "page";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `صفحة ${pageNumber} من ${pdf.numPages}`);

    const context = canvas.getContext("2d", { alpha: false });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    pagesNode.appendChild(canvas);

    await page.render({ canvasContext: context, viewport }).promise;
    page.cleanup();
  }

  status.hidden = true;
}

if (!file) {
  showError("لم يتم تحديد رابط ملف PDF.");
} else {
  try {
    const task = pdfjsLib.getDocument({
      url: file,
      withCredentials: false,
      disableRange: true,
      disableStream: true,
      disableAutoFetch: true
    });
    const pdf = await task.promise;
    await renderWholeDocument(pdf);
  } catch (error) {
    showError("لم نتمكن من فتح الملف. قد يكون رابط الملف غير متاح أو يمنع المتصفح الوصول إليه. التفاصيل: " + error.message);
  }
}
