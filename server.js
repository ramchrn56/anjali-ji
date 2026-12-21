
import express from "express";
import dotenv from "dotenv";
import WebSocket from "ws";
import { encode, decode } from "@msgpack/msgpack";

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.static(process.cwd()));

app.post("/api/chat", async (req, res) => {
    const totalStart = Date.now();

    try {
        const message = req.body.message;

        if (!message) {
            return res.status(400).json({
                error: "Message is missing"
            });
        }

        const geminiKey = process.env.GEMINI_API_KEY;
        const fishKey = process.env.FISH_AUDIO_KEY;
        const referenceId = process.env.FISH_REFERENCE_ID;

        if (!geminiKey || !fishKey || !referenceId) {
            throw new Error("API key or Reference ID is missing");
        }

        // STEP 1: Gemini response
        const geminiStart = Date.now();

        const geminiResponse = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": geminiKey
                },
                body: JSON.stringify({
                    system_instruction: {
                        parts: [{
                            text:
                                "You are Anjali, a warm and friendly Hindi-speaking AI companion. Reply in natural, simple Hindi. Keep every reply short, usually one or two sentences. Answer directly. Avoid unnecessary explanations and long introductions. Never claim to be a real human."
                        }]
                    },
                    contents: [{
                        role: "user",
                        parts: [{ text: message }]
                    }],
                    generationConfig: {
                        maxOutputTokens: 120,
                        temperature: 0.7
                    }
                })
            }
        );

        if (!geminiResponse.ok) {
            throw new Error(
                "Gemini Error: " +
                await geminiResponse.text()
            );
        }

        const geminiData = await geminiResponse.json();

        const reply = geminiData.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join(" ")
            .trim();

        if (!reply) {
            throw new Error("Gemini returned an empty reply");
        }

        console.log(
            "Gemini time:",
            Date.now() - geminiStart,
            "ms"
        );

        // STEP 2: Start streaming response to browser
        res.status(200);
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders?.();

        function sendEvent(event, data) {
            if (!res.writableEnded) {
                res.write(
                    `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
                );
            }
        }

        // Send text immediately
        sendEvent("reply", { reply });

        // STEP 3: Fish Audio WebSocket streaming
        const fishStart = Date.now();

        const ws = new WebSocket(
            "wss://api.fish.audio/v1/tts/live",
            {
                headers: {
                    "Authorization": `Bearer ${fishKey}`,
                    "model": "s2.1-pro-free"
                }
            }
        );

        let finished = false;

        const cleanup = () => {
            if (ws.readyState === WebSocket.OPEN ||
                ws.readyState === WebSocket.CONNECTING) {
                ws.close();
            }
        };

        req.on("aborted", cleanup);

        res.on("close", () => {
            if (!res.writableEnded) {
                cleanup();
            }
        });

        ws.on("open", () => {
            // Start Fish Audio session with existing Anjali voice
            ws.send(encode({
                event: "start",
                request: {
                    text: "",
                    reference_id: referenceId,
                    format: "mp3"
                }
            }));

            // Send the generated Hindi text
            ws.send(encode({
                event: "text",
                text: reply
            }));

            // Tell Fish Audio that text input is complete
            ws.send(encode({
                event: "stop"
            }));
        });

        ws.on("message", (data) => {
            try {
                const event = decode(data);

                if (event.event === "audio") {
                    const audioChunk = Buffer.from(event.audio);

                    // Send each audio chunk as soon as it arrives
                    sendEvent("audio", {
                        audio: audioChunk.toString("base64")
                    });
                }

                if (event.event === "finish") {
                    finished = true;

                    console.log(
                        "Fish Audio streaming time:",
                        Date.now() - fishStart,
                        "ms"
                    );

                    sendEvent("done", {
                        reason: event.reason || "stop"
                    });

                    console.log(
                        "Total response time:",
                        Date.now() - totalStart,
                        "ms"
                    );

                    res.end();
                    cleanup();
                }
            } catch (error) {
                console.error("Fish Audio message error:", error);

                sendEvent("error", {
                    error: "Could not process Fish Audio response"
                });

                res.end();
                cleanup();
            }
        });

        ws.on("error", (error) => {
            console.error("Fish Audio WebSocket error:", error);

            if (!finished) {
                sendEvent("error", {
                    error: "Fish Audio connection failed"
                });

                if (!res.writableEnded) {
                    res.end();
                }
            }
        });

        ws.on("close", () => {
            if (!finished && !res.writableEnded) {
                sendEvent("error", {
                    error: "Fish Audio stream closed unexpectedly"
                });

                res.end();
            }
        });

    } catch (error) {
        console.error("Error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                error: error.message
            });
        } else if (!res.writableEnded) {
            res.write(
                `event: error\ndata: ${JSON.stringify({
                    error: error.message
                })}\n\n`
            );
            res.end();
        }
    }
});

const PORT = 3000;

app.listen(PORT, () => {
    console.log(
        `Anjali running at http://localhost:${PORT}`
    );
});
