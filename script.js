var { pdfjsLib } = globalThis;
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://unpkg.com/pdfjs-dist/build/pdf.worker.mjs";

const dropZone = document.querySelector("#drop-zone");
const fileInput = document.querySelector("#file-input");
const container = document.querySelector(".pdf-editor__thumbnail-container");
const saveButton = document.querySelector(".button--save");
const loader = document.getElementById("loader");

let pages = [];

dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
});

dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");

    const files = e.dataTransfer.files;
    if (files.length === 0) return;

    if (files[0].type === "application/pdf") {
        handleFile(files[0]);
    } else {
        alert("Please upload a PDF file.");
    }
});

dropZone.addEventListener("click", () => {
    fileInput.click();
});

fileInput.addEventListener("change", () => {
    if (fileInput.files.length === 0) return;

    const file = fileInput.files[0];
    if (file.type === "application/pdf") {
        adjustInputContainerAfterFileLoad();
        handleFile(file);
    } else {
        alert("Please select a PDF file.");
    }
});

const adjustInputContainerAfterFileLoad = () => {
    const inputContainer = document.querySelector(".pdf-editor__input-container");
    if (inputContainer) {
        inputContainer.querySelector("p").textContent = "Load new file";
        inputContainer.querySelector("span").style.display = "none";
        dropZone.classList.add("pdf-editor__drop-zone--min");
        saveButton.classList.remove("hidden");
        clearThumbnails();
    }
};

const clearThumbnails = () => {
    pages = [];
    container.innerHTML = "";
};

const handleFile = async (file) => {
    const uint8 = new Uint8Array(await file.arrayBuffer());
    const pdfUint8 = uint8.slice();
    const keepUint8 = uint8.slice();
    const pdf = await pdfjsLib.getDocument({ data: pdfUint8 }).promise;
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        pages.push({ type: "pdf", pdfPage: page, fileBuffer: keepUint8, pageNumber: i });
    }
    renderThumbnailsGrid();
};

const renderThumbnailItem = (width, height, idx) => {
    const thumbnailContainer = document.createElement("div");
    thumbnailContainer.className = "thumbnail";
    thumbnailContainer.dataset.index = idx;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    thumbnailContainer.appendChild(canvas);
    const thumbnailContext = canvas.getContext("2d");

    const index = document.createElement("p");
    index.innerHTML = `Page ${idx + 1} / ${pages.length}`;
    index.className = "thumbnail__index";

    thumbnailContainer.appendChild(index);

    const removeBtn = document.createElement("button");
    removeBtn.innerHTML = "×";
    removeBtn.className = "thumbnail__remove";
    removeBtn.onclick = () => {
        pages.splice(idx, 1);
        renderThumbnailsGrid();
    };

    thumbnailContainer.appendChild(removeBtn);
    thumbnailContainer.appendChild(addNewBlankPageButton());

    return { thumbnailContainer, thumbnailContext };
};

const handleAddNewBlankPage = (event) => {
    const thumbnailDiv = event.currentTarget.closest(".thumbnail");

    if (!thumbnailDiv) {
        console.warn("Nie znaleziono rodzica z klasą 'thumbnail'. Dodaj na koniec.");
        pages.push({ type: "blank", pdfPage: null });
    } else {
        const index = parseInt(thumbnailDiv.dataset.index, 10);

        if (isNaN(index)) {
            console.warn("Niepoprawny data-index. Dodaj na koniec.");
            pages.push({ type: "blank", pdfPage: null });
        } else {
            pages.splice(index + 1, 0, { type: "blank", pdfPage: null });
        }
    }

    renderThumbnailsGrid();
};

const addNewBlankPageButton = () => {
    const addPageButton = document.createElement("div");
    addPageButton.className = "thumbnail__add";
    addPageButton.textContent = "+";
    addPageButton.onclick = handleAddNewBlankPage;

    return addPageButton;
};

const renderThumbnailsGrid = () => {
    container.innerHTML = "";
    const SCALE = 0.3;

    pages.forEach((page, idx) => {
        const { thumbnailContainer, thumbnailContext } = renderThumbnailItem(
            595 * SCALE,
            842 * SCALE,
            idx
        );

        if (page.type === "pdf") {
            container.appendChild(thumbnailContainer);

            const viewport = page.pdfPage.getViewport({ scale: SCALE });
            page.pdfPage.render({ canvasContext: thumbnailContext, viewport: viewport });
        } else if (page.type === "blank") {
            container.appendChild(thumbnailContainer);
        }
    });

    if (pages.length === 0) {
        container.appendChild(addNewBlankPageButton());
    }
};

const handleSaveAndDownload = async () => {
    const { PDFDocument } = PDFLib;
    const newPdf = await PDFDocument.create();

    for (const page of pages) {
        if (page.type === "pdf") {
            const srcDoc = await PDFDocument.load(page.fileBuffer);
            const [copied] = await newPdf.copyPages(srcDoc, [page.pageNumber - 1]);
            newPdf.addPage(copied);
        } else {
            newPdf.addPage([595, 842]);
        }
    }

    const pdfBytes = await newPdf.save();
    const blob = new Blob([pdfBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "merged.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
};

saveButton.addEventListener("click", async () => {
    startLoading();

    try {
        await handleSaveAndDownload();
    } catch (err) {
        console.error(err);
        alert("Błąd przy zapisie PDF");
    } finally {
        finishLoading();
    }
});

const startLoading = () => {
    loader.style.display = "flex";
};

const finishLoading = () => {
    loader.style.display = "none";
};

new Sortable(container, {
    animation: 150,
    filter: ".thumbnail__add",
    preventOnFilter: false,

    onEnd: (event) => {
        if (event.oldIndex == null || event.newIndex == null) return;
        if (event.item.classList.contains("thumbnail__add") || pages.length === 0) return;

        const movedItem = pages.splice(event.oldIndex, 1)[0];
        pages.splice(event.newIndex, 0, movedItem);
        renderThumbnailsGrid();
    },
});
