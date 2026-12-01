const API_URL = "http://127.0.0.1:8000";

const videoInput = document.getElementById("videoInput");
const uploadArea = document.getElementById("uploadArea");
const uploadTitle = document.getElementById("uploadTitle");
const uploadText = document.getElementById("uploadText");
const selectedFile = document.getElementById("selectedFile");
const executeButton = document.getElementById("executeButton");

const progressContainer = document.getElementById("progressContainer");
const progressBar = document.getElementById("progressBar");
const progressPercent = document.getElementById("progressPercent");
const processingStatus = document.getElementById("processingStatus");

const emptyState = document.getElementById("emptyState");
const resultState = document.getElementById("resultState");
const resultsSection = document.getElementById("resultsSection");

const videoPreview = document.getElementById("videoPreview");
const downloadButton = document.getElementById("downloadButton");
const sourcePreview = document.getElementById("sourcePreview");

const fireConfidence = document.getElementById("fireConfidence");
const smokeConfidence = document.getElementById("smokeConfidence");
const fireCount = document.getElementById("fireCount");
const smokeCount = document.getElementById("smokeCount");
const totalDetections = document.getElementById("totalDetections");

let selectedVideo = null;


/* =========================
   SELECT VIDEO
========================= */

function selectVideo(file) {

    if (!file || !file.type.startsWith("video/")) {
        alert("Please select a valid video file.");
        return;
    }

    selectedVideo = file;

    uploadTitle.textContent = "Video selected";
    uploadText.textContent = file.name;
    selectedFile.textContent = `Selected: ${file.name}`;

    const previewURL = URL.createObjectURL(file);

    if (sourcePreview) {
        sourcePreview.src = previewURL;
        sourcePreview.style.display = "block";
        sourcePreview.load();
    }

    console.log("Selected video:", file.name);
}


/* =========================
   FILE INPUT
========================= */

videoInput.addEventListener("change", function () {

    const file = this.files[0];

    if (file) {
        selectVideo(file);
    }

});


/* =========================
   DRAG & DROP
========================= */

uploadArea.addEventListener("dragover", function (event) {

    event.preventDefault();

    uploadArea.style.borderColor = "#ff6b1a";

});


uploadArea.addEventListener("dragleave", function () {

    uploadArea.style.borderColor = "#303b49";

});


uploadArea.addEventListener("drop", function (event) {

    event.preventDefault();

    uploadArea.style.borderColor = "#303b49";

    const file = event.dataTransfer.files[0];

    if (file) {
        selectVideo(file);
    }

});


/* =========================
   EXECUTE DETECTION
========================= */

executeButton.addEventListener("click", async function () {

    if (!selectedVideo) {

        alert("Please upload a video first.");

        return;
    }


    executeButton.disabled = true;
    executeButton.textContent = "⏳ Processing...";


    progressContainer.style.display = "block";

    emptyState.style.display = "block";
    resultState.style.display = "none";


    /*
       No fake progress percentage.
       We show Processing until the real
       backend finishes.
    */

    progressBar.style.width = "0%";
    progressPercent.textContent = "Processing...";

    processingStatus.textContent =
        "Uploading video...";


    const formData = new FormData();

    formData.append("file", selectedVideo);


    try {

        console.log("Sending video to backend...");

        processingStatus.textContent =
            "AI analysis in progress...";


        /* =========================
           SEND TO FASTAPI
        ========================= */

        const response = await fetch(
            `${API_URL}/predict`,
            {
                method: "POST",
                body: formData
            }
        );


        if (!response.ok) {

            throw new Error(
                `Backend error: ${response.status}`
            );

        }


        const data = await response.json();

        console.log("Backend response:", data);


        if (data.status !== "success") {

            throw new Error(
                data.message || "Detection failed."
            );

        }


        /* =========================
           REAL COMPLETION
        ========================= */

        progressBar.style.width = "100%";
        progressPercent.textContent = "100%";

        processingStatus.textContent =
            "Detection complete";


        /* =========================
           OUTPUT VIDEO
        ========================= */

        if (data.output_video) {

            const outputVideoURL =
                `${API_URL}${data.output_video}`;

            videoPreview.src =
                outputVideoURL;

            videoPreview.load();

            downloadButton.href =
                outputVideoURL;

            downloadButton.download =
                `detected_${selectedVideo.name}`;

        }


        /* =========================
           SHOW RESULT
        ========================= */

        emptyState.style.display = "none";
        resultState.style.display = "block";
        resultsSection.style.display = "block";


        /* =========================
           UPDATE REAL DASHBOARD DATA
        ========================= */

        displayDetectionResults(data);


        console.log(
            "Detection completed successfully."
        );

    }


    catch (error) {

        console.error(
            "Detection error:",
            error
        );

        progressBar.style.width = "0%";
        progressPercent.textContent = "—";

        processingStatus.textContent =
            "Detection failed";

        alert(
            "Could not connect to the detection backend.\n\n" +
            error.message
        );

    }


    finally {

        executeButton.disabled = false;

        executeButton.textContent =
            "⚡ Execute Detection";

    }

});


/* =========================
   DISPLAY REAL RESULTS
========================= */

function displayDetectionResults(data) {

    const confidence =
        data.average_confidence || {};

    const counts =
        data.detection_counts || {};


    /* =========================
       FIRE
    ========================= */

    if (confidence.fire !== undefined) {

        fireConfidence.textContent =
            `${(confidence.fire * 100).toFixed(1)}%`;

    } else {

        fireConfidence.textContent = "—";

    }


    const fireDetections =
        counts.fire || 0;

    fireCount.textContent =
        `${fireDetections} detection${fireDetections === 1 ? "" : "s"}`;


    /* =========================
       SMOKE
    ========================= */

    if (confidence.smoke !== undefined) {

        smokeConfidence.textContent =
            `${(confidence.smoke * 100).toFixed(1)}%`;

    } else {

        smokeConfidence.textContent = "—";

    }


    const smokeDetections =
        counts.smoke || 0;

    smokeCount.textContent =
        `${smokeDetections} detection${smokeDetections === 1 ? "" : "s"}`;


    /* =========================
       TOTAL
    ========================= */

    const total =
        fireDetections + smokeDetections;

    totalDetections.textContent =
        total;


    /* =========================
       AI RESULT BOX
    ========================= */

    let resultBox =
        document.getElementById("aiResults");


    if (!resultBox) {

        resultBox =
            document.createElement("div");

        resultBox.id =
            "aiResults";

        resultBox.style.marginTop =
            "20px";

        resultBox.style.padding =
            "20px";

        resultBox.style.borderRadius =
            "12px";

        resultBox.style.background =
            "#111923";

        resultBox.style.color =
            "white";

        resultsSection.appendChild(
            resultBox
        );

    }


    let html = `
        <h3>🔥 AI Detection Results</h3>

        <p>
            <strong>Status:</strong>
            ${data.alert_status || "SAFE"}
        </p>
    `;


    if (confidence.fire !== undefined) {

        html += `
            <p>
                🔥 Fire Average Confidence:
                <strong>
                    ${(confidence.fire * 100).toFixed(1)}%
                </strong>
            </p>
        `;

    }


    if (confidence.smoke !== undefined) {

        html += `
            <p>
                💨 Smoke Average Confidence:
                <strong>
                    ${(confidence.smoke * 100).toFixed(1)}%
                </strong>
            </p>
        `;

    }


    if (
        confidence.fire === undefined &&
        confidence.smoke === undefined
    ) {

        html += `
            <p>
                No smoke or fire detected.
            </p>
        `;

    }


    html += `
        <p style="margin-top:15px;">
            ✅ Processing completed successfully.
        </p>
    `;


    resultBox.innerHTML =
        html;
}