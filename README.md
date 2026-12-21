
<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Natkhat Anjali ❤️</title>

<style>
body {
    background: #190019;
    color: white;
    font-family: Arial;
    text-align: center;
    padding: 30px;
}

h1 {
    color: #ffb6d5;
}

button {
    background: #ff1493;
    color: white;
    border: none;
    padding: 15px 25px;
    border-radius: 12px;
    font-size: 18px;
    cursor: pointer;
}

#status, #answer {
    margin: 20px;
    font-size: 18px;
    line-height: 1.5;
}
</style>
</head>

<body>

<h1>❤️ Natkhat Anjali ❤️</h1>

<p>अपनी बात बोलो, मैं सुन रही हूँ।</p>

<button id="micButton" onclick="toggleListening()">
🎤 बातचीत शुरू करो
</button>

<p id="status">तैयार हूँ ❤️</p>

<div id="answer"></div>

<script>
let isActive = false;
let isProcessing = false;
let recognition = null;
let currentAudio = null;
let currentController = null;
let currentMediaSource = null;
let currentSourceBuffer = null;
let audioQueue = [];
let fallbackChunks = [];
let streamFinished = false;
let mediaReady = false;
let streamingSupported = false;
let objectURL = null;

const statusText = document.getElementById("status");
const answerBox = document.getElementById("answer");
const micButton = document.getElementById("micButton");

function toggleListening() {
    if (isActive) {
        stopConversation();
    } else {
        isActive = true;
        micButton.innerText = "⏹ बातचीत बंद करो";
        listenAgain();
    }
}

function stopConversation() {
    isActive = false;
    isProcessing = false;

    if (recognition) {
        recognition.onend = null;
        recognition.onerror = null;
        recognition.onresult = null;

        try {
            recognition.stop();
        } catch (e) {}

        recognition = null;
    }

    if (currentController) {
        currentController.abort();
        currentController = null;
    }

    if (currentAudio) {
        currentAudio.pause();
        currentAudio.src = "";
        currentAudio = null;
    }

    cleanupAudio();

    micButton.innerText = "🎤 बातचीत शुरू करो";
    statusText.innerText = "बातचीत बंद हो गई ❤️";
}

function cleanupAudio() {
    audioQueue = [];
    fallbackChunks = [];
    streamFinished = false;
    mediaReady = false;
    streamingSupported = false;
    currentSourceBuffer = null;
    currentMediaSource = null;

    if (objectURL) {
        URL.revokeObjectURL(objectURL);
        objectURL = null;
    }
}

function listenAgain() {
    if (!isActive || isProcessing) return;

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        statusText.innerText =
            "कृपया Google Chrome इस्तेमाल करें।";

        isActive = false;
        micButton.innerText = "🎤 बातचीत शुरू करो";
        return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "hi-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    statusText.innerText = "🎤 Anjali सुन रही है...";

    recognition.onresult = async function(event) {
        if (!isActive) return;

        const question =
            event.results[0][0].transcript;

        isProcessing = true;

        statusText.innerText = "तुमने कहा: " + question;

        try {
            await sendMessage(question);
        } catch (error) {
            if (error.name !== "AbortError") {
                statusText.innerText =
                    "Error: " + error.message;
            }
        } finally {
            isProcessing = false;

            if (isActive) {
                statusText.innerText =
                    "🎤 Anjali फिर से सुन रही है...";

                setTimeout(listenAgain, 500);
            }
        }
    };

    recognition.onerror = function(event) {
        if (!isActive) return;

        if (
            event.error === "not-allowed" ||
            event.error === "service-not-allowed"
        ) {
            statusText.innerText =
                "माइक की अनुमति नहीं मिली। Chrome में Microphone Allow करो।";

            isActive = false;
            micButton.innerText = "🎤 बातचीत शुरू करो";
            return;
        }

        if (event.error !== "no-speech") {
            statusText.innerText =
                "Microphone error: " + event.error;
        }
    };

    recognition.onend = function() {
        if (isActive && !isProcessing) {
            setTimeout(listenAgain, 500);
        }
    };

    try {
        recognition.start();
    } catch (error) {
        statusText.innerText =
            "माइक शुरू नहीं हो पाया: " + error.message;
    }
}

function decodeBase64(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
}

function setupStreamingAudio() {
    cleanupAudio();

    currentAudio = new Audio();
    currentAudio.preload = "auto";

    if (
        !window.MediaSource ||
        !MediaSource.isTypeSupported("audio/mpeg")
    ) {
        streamingSupported = false;
        return;
    }

    streamingSupported = true;
    currentMediaSource = new MediaSource();

    objectURL = URL.createObjectURL(currentMediaSource);
    currentAudio.src = objectURL;

    currentMediaSource.addEventListener("sourceopen", () => {
        if (!isActive || !currentMediaSource) return;

        try {
            currentSourceBuffer =
                currentMediaSource.addSourceBuffer("audio/mpeg");

            currentSourceBuffer.mode = "sequence";

            currentSourceBuffer.addEventListener(
                "updateend",
                processAudioQueue
            );

            mediaReady = true;
            processAudioQueue();

        } catch (error) {
            console.error("Streaming setup error:", error);
            streamingSupported = false;
        }
    }, { once: true });
}

function processAudioQueue() {
    if (!streamingSupported || !mediaReady) return;
    if (!currentSourceBuffer || !currentMediaSource) return;
    if (currentSourceBuffer.updating) return;

    if (audioQueue.length > 0) {
        const chunk = audioQueue.shift();

        try {
            currentSourceBuffer.appendBuffer(chunk);

            if (currentAudio.paused) {
                currentAudio.play().catch(error => {
                    console.log("Audio playback:", error);
                });
            }
        } catch (error) {
            console.error("Audio chunk error:", error);
        }

        return;
    }

    if (
        streamFinished &&
        currentMediaSource.readyState === "open"
    ) {
        try {
            currentMediaSource.endOfStream();
        } catch (error) {
            console.log(error);
        }
    }
}

function handleAudioChunk(base64) {
    const chunk = decodeBase64(base64);

    if (streamingSupported) {
        audioQueue.push(chunk);
        processAudioQueue();
    } else {
        fallbackChunks.push(chunk);
    }
}

function finishAudio() {
    streamFinished = true;

    if (streamingSupported) {
        processAudioQueue();
    } else if (fallbackChunks.length > 0) {
        const blob = new Blob(fallbackChunks, {
            type: "audio/mpeg"
        });

        objectURL = URL.createObjectURL(blob);
        currentAudio = new Audio(objectURL);

        currentAudio.play().catch(error => {
            console.error("Audio playback error:", error);
        });
    }
}

function waitForAudioEnd() {
    return new Promise(resolve => {
        if (!currentAudio) {
            resolve();
            return;
        }

        if (
            currentAudio.ended ||
            (streamFinished && currentAudio.paused)
        ) {
            resolve();
            return;
        }

        currentAudio.addEventListener("ended", resolve, {
            once: true
        });

        currentAudio.addEventListener("error", resolve, {
            once: true
        });
    });
}

async function sendMessage(question) {
    setupStreamingAudio();

    currentController = new AbortController();

    statusText.innerText =
        "❤️ Anjali जवाब तैयार कर रही है...";

    const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            message: question
        }),
        signal: currentController.signal
    });

    if (!response.ok) {
        let errorMessage = "Server error";

        try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
        } catch (e) {}

        throw new Error(errorMessage);
    }

    if (!response.body) {
        throw new Error("Streaming response उपलब्ध नहीं है।");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let completed = false;
    let audioStarted = false;

    statusText.innerText =
        "❤️ Anjali बोल रही है...";

    async function handleEvent(block) {
        const lines = block.split("\n");

        let eventName = "message";
        let dataText = "";

        for (const line of lines) {
            if (line.startsWith("event:")) {
                eventName = line.slice(6).trim();
            }

            if (line.startsWith("data:")) {
                dataText += line.slice(5).trim();
            }
        }

        if (!dataText) return;

        const data = JSON.parse(dataText);

        if (eventName === "reply") {
            answerBox.innerText = data.reply || "";
        }

        if (eventName === "audio") {
            if (!audioStarted) {
                audioStarted = true;
                statusText.innerText =
                    "❤️ Anjali बोल रही है...";
            }

            handleAudioChunk(data.audio);
        }

        if (eventName === "done") {
            completed = true;
            finishAudio();
        }

        if (eventName === "error") {
            throw new Error(
                data.error || "Audio streaming error"
            );
        }
    }

    while (true) {
        const result = await reader.read();

        if (!isActive) {
            await reader.cancel();
            return;
        }

        if (result.done) break;

        buffer += decoder.decode(result.value, {
            stream: true
        });

        const blocks = buffer.split("\n\n");
        buffer = blocks.pop();

        for (const block of blocks) {
            await handleEvent(block);
        }
    }

    buffer += decoder.decode();

    if (buffer.trim()) {
        await handleEvent(buffer);
    }

    if (!completed) {
        throw new Error(
            "Audio stream पूरा होने से पहले बंद हो गया।"
        );
    }

    await waitForAudioEnd();

    if (currentAudio) {
        currentAudio.pause();
        currentAudio.src = "";
        currentAudio = null;
    }

    cleanupAudio();
    currentController = null;
}

</script>
</body>
</html>
