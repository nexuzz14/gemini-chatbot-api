import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import fs from 'fs/promises';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';


const extractGeneratedText = (data) => {
    try {
        const text =
            data?.response?.candidates?.[0]?.content?.parts?.[0]?.text ??
            data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 
            data?.response?.candidates?.[0]?.content?.text;

        return text ?? JSON.stringify(data, null, 2);
    } catch (err) {
        console.error("Galat ketika mengambil text:", err);
        return JSON.stringify(data, null, 2);
    }
}

// declare variable untuk express
const app = express();
// declare variable untuk multer
const upload = multer();

// buat 2 variable ajaib

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// declare variable default-nya
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_PORT = 3000;

const modelMapper = {
    'flash': 'gemini-2.5-flash',
    'flash-lite': 'gemini-2.5-flash-lite',
    'pro': 'gemini-2.5-pro'
}

// helper function yang menentukan model mana yang digunakan
const determineGeminiModel = (key) => {
    return modelMapper[key] ?? DEFAULT_GEMINI_MODEL;
}


// instantiation --> memanggil class menjadi sebuah instance
const ai = new GoogleGenAI({
    apiKey: process.env.GOOGLE_AI_STUDIO_API_KEY
});

// memanggil middleware untuk bisa handle cors
app.use(cors());

// memanggil middleware untuk bisa terima header
// dengan Content-Type: application/json
app.use(express.json());

// memanggil middleware untuk bisa handle cors
app.use(express.static(path.join(__dirname, 'public')));

// tambah routing untuk handle model-nya
// app.post('/', (req, res) => {})

app.post('/generate-text', async (req, res) => {
    try {
        const prompt = req.body?.prompt;

        // guard clause
        if (!prompt) {
            res.status(400).json({ message: "Belum ada prompt yang diisi!" });
            return;
        }

        const aiResponse = await ai.models.generateContent({
            model: DEFAULT_GEMINI_MODEL,
            contents: prompt
        });

        res.json({ result: extractGeneratedText(aiResponse) });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/chat', async (req, res) => {
    try {
        if (!req.body) {
            return res.status(400).json({ message: "Invalid request body!" });
        }
        const { messages } = req.body;
        if (!messages) {
            return res.status(400).json({ message: "Pesannya masih kosong nih!" });
        }
        const payload = messages.map(msg => ({
            role: msg.role,
            parts: [{ text: msg.content }]
        }));

        const aiResponse = await ai.models.generateContent({
            model: determineGeminiModel('flash'),
            contents: payload,
            config: {
                systemInstruction: "Anda adalah chatter terhandal."
            }
        });

        const rawText = aiResponse.candidates[0].content.parts[0].text;
        
        res.json({ reply: rawText });

    } catch (e) {
        // Tambahkan console.log di sini juga untuk melihat error di server
        console.error("Terjadi error di endpoint /chat:", e);
        res.status(500).json({ message: e.message });
    }
});

app.post(
    '/generate-text-from-image',
    upload.single('image'),
    async (req, res) => {
        try {
            const prompt = req.body?.prompt;

            // guard clause 1
            if (!prompt) {
                res.status(400).json({ message: "Belum ada prompt yang diisi!" });
                return;
            }

            const file = req.file;

            // guard clause
            if (!file) {
                res.status(400).json({ message: "File 'image' harus di-upload!" });
                return;
            }

            const imgBase64 = file.buffer.toString('base64');

            const aiResponse = await ai.models.generateContent({
                model: DEFAULT_GEMINI_MODEL,
                contents: [
                    { text: prompt },
                    { inlineData: { mimeType: file.mimetype, data: imgBase64 } }
                ]
            });

            res.json({ result: extractGeneratedText(aiResponse) });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/chat-with-image',
    upload.single('image'), // Multer tetap di sini, tapi gambar bersifat opsional setelah pesan pertama
    async (req, res) => {
        try {
            // Messages harus dikirim sebagai string JSON jika menggunakan form-data, lalu di-parse
            const messages = JSON.parse(req.body.messages);
            const file = req.file;

            if (file) {
                const supportedImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'];
                if (!supportedImageTypes.includes(file.mimetype)) {
                    // Kirim error yang jelas, jangan sampai crash
                    return res.status(400).json({ message: `Tipe file tidak didukung oleh server: ${file.mimetype}` });
                }
            }

            // Guard clause
            if (!messages || messages.length === 0) {
                return res.status(400).json({ message: "Messages tidak boleh kosong!" });
            }

            // Map messages ke format payload yang dimengerti AI
            const payload = messages.map((msg, index) => {
                // Pesan pertama DAN ada file yang di-upload? Lampirkan gambar.
                if (index === 0 && file) {
                    const imgBase64 = file.buffer.toString('base64');
                    return {
                        role: msg.role,
                        parts: [
                            { text: msg.content }, // Teks dari pesan pertama
                            {
                                inlineData: {
                                    mimeType: file.mimetype,
                                    data: imgBase64
                                }
                            }
                        ]
                    };
                }

                // Untuk pesan selanjutnya, atau jika pesan pertama tidak ada gambar
                return {
                    role: msg.role,
                    parts: [{ text: msg.content }]
                };
            });

            const aiResponse = await ai.models.generateContent({
                model: determineGeminiModel('flash'), 
                contents: payload,
            });

            const rawText = aiResponse.candidates[0].content.parts[0].text;
        
            res.json({ reply: rawText });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/generate-text-from-document',
    upload.single('document'),
    async (req, res) => {
        try {
            const prompt = req.body?.prompt;

            // guard clause 1
            if (!prompt) {
                res.status(400).json({ message: "Belum ada prompt yang diisi!" });
                return;
            }

            const file = req.file;

            // guard clause
            if (!file) {
                res.status(400).json({ message: "File 'document' harus di-upload!" });
                return;
            }

            const docBase64 = file.buffer.toString('base64');

            const aiResponse = await ai.models.generateContent({
                model: DEFAULT_GEMINI_MODEL,
                contents: [
                    { text: prompt },
                    { inlineData: { mimeType: file.mimetype, data: docBase64 } }
                ]
            });

            res.json({ result: extractGeneratedText(aiResponse) });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/chat-with-document',
    upload.single('document'), // Multer tetap di sini, tapi gambar bersifat opsional setelah pesan pertama
    async (req, res) => {
        try {
            // Messages harus dikirim sebagai string JSON jika menggunakan form-data, lalu di-parse
            const messages = JSON.parse(req.body.messages);
            const file = req.file;

            // Guard clause
            if (!messages || messages.length === 0) {
                return res.status(400).json({ message: "Messages tidak boleh kosong!" });
            }

            // Map messages ke format payload yang dimengerti AI
            const payload = messages.map((msg, index) => {
                // Pesan pertama DAN ada file yang di-upload? Lampirkan gambar.
                if (index === 0 && file) {
                    const docBase64 = file.buffer.toString('base64');
                    return {
                        role: msg.role,
                        parts: [
                            { text: msg.content }, // Teks dari pesan pertama
                            {
                                inlineData: {
                                    mimeType: file.mimetype,
                                    data: docBase64
                                }
                            }
                        ]
                    };
                }

                // Untuk pesan selanjutnya, atau jika pesan pertama tidak ada gambar
                return {
                    role: msg.role,
                    parts: [{ text: msg.content }]
                };
            });

            const aiResponse = await ai.models.generateContent({
                model: determineGeminiModel('flash'), 
                contents: payload,
            });

            const rawText = aiResponse.candidates[0].content.parts[0].text;
        
            res.json({ reply: rawText });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/generate-text-from-audio',
    upload.single('audio'),
    async (req, res) => {
        try {
            const prompt = req.body?.prompt;

            // guard clause 1
            if (!prompt) {
                res.status(400).json({ message: "Belum ada prompt yang diisi!" });
                return;
            }

            const file = req.file;

            // guard clause
            if (!file) {
                res.status(400).json({ message: "File 'document' harus di-upload!" });
                return;
            }

            const audioBase64 = file.buffer.toString('base64');

            const aiResponse = await ai.models.generateContent({
                model: DEFAULT_GEMINI_MODEL,
                contents: [
                    { text: prompt },
                    { inlineData: { mimeType: file.mimetype, data: audioBase64 } }
                ]
            });

            res.json({ result: extractGeneratedText(aiResponse) });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);

app.post(
    '/chat-with-audio',
    upload.single('audio'), // Multer tetap di sini, tapi gambar bersifat opsional setelah pesan pertama
    async (req, res) => {
        try {
            // Messages harus dikirim sebagai string JSON jika menggunakan form-data, lalu di-parse
            const messages = JSON.parse(req.body.messages);
            const file = req.file;

            // Guard clause
            if (!messages || messages.length === 0) {
                return res.status(400).json({ message: "Messages tidak boleh kosong!" });
            }

            // Map messages ke format payload yang dimengerti AI
            const payload = messages.map((msg, index) => {
                // Pesan pertama DAN ada file yang di-upload? Lampirkan gambar.
                if (index === 0 && file) {
                    const audioBase64 = file.buffer.toString('base64');
                    return {
                        role: msg.role,
                        parts: [
                            { text: msg.content }, // Teks dari pesan pertama
                            {
                                inlineData: {
                                    mimeType: file.mimetype,
                                    data:audioBase64
                                }
                            }
                        ]
                    };
                }

                // Untuk pesan selanjutnya, atau jika pesan pertama tidak ada gambar
                return {
                    role: msg.role,
                    parts: [{ text: msg.content }]
                };
            });

            const aiResponse = await ai.models.generateContent({
                model: determineGeminiModel('flash'), 
                contents: payload,
            });

            const rawText = aiResponse.candidates[0].content.parts[0].text;
        
            res.json({ reply: rawText });
        } catch (err) {
            res.status(500).json({ message: err.message });
        }
    }
);


app.listen(DEFAULT_PORT, () => {
    console.log("Buka di sini: http://localhost:3000");
});