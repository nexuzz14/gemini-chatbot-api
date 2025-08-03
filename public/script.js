document.addEventListener("DOMContentLoaded", () => {
    class ModernChatbot {
        constructor() {
            // === DOM Elements (ID disesuaikan dengan HTML Anda) ===
            this.chatBox = document.getElementById("chatBox");
            this.form = document.getElementById("chatForm");
            this.userInput = document.getElementById("messageInput"); // Diperbaiki dari 'user-input'
            this.fileInput = document.getElementById("file-input");      // Menggunakan ID dari HTML yang diperbaiki
            this.attachBtn = document.getElementById("attach-btn");
            this.typingIndicatorTemplate = document.getElementById("typingIndicator"); // Diperbaiki dari 'typing-indicator-template'

            // Periksa jika ada elemen yang tidak ditemukan
            if (!this.form || !this.userInput || !this.chatBox) {
                console.error("Elemen chatbot penting tidak ditemukan! Periksa ID di HTML Anda.");
                return;
            }

            // === State Management ===
            this.conversationHistory = [];

            // Memulai chatbot
            this.init();
        }

        /**
         * Inisialisasi semua event listener dan pesan selamat datang.
         */
        init() {
            this.form.addEventListener("submit", this.handleFormSubmit.bind(this));
            this.attachBtn.addEventListener("click", () => this.fileInput.click());
            this.userInput.addEventListener("keydown", this.handleEnterKey.bind(this));
            this.fileInput.addEventListener('change', this.handleFileSelection.bind(this));
            this.showWelcomeMessage();
        }

        /**
         * Menangani pengiriman form utama.
         */
        async handleFormSubmit(e) {
            e.preventDefault();
            const userMessage = this.userInput.value.trim();
            const file = this.fileInput.files[0];

            if (file && file.type.startsWith('image/')) {
                const supportedImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'];
                if (!supportedImageTypes.includes(file.type)) {
                    // Tampilkan error di chat dan hentikan proses
                    this.addMessage(`Error: Tipe file gambar "${file.type}" tidak didukung. Silakan gunakan PNG, JPEG, atau WEBP.`, 'bot');
                    // Reset input file
                    this.fileInput.value = ''; 
                    return; // Hentikan eksekusi
                }
            }

            if (!userMessage && !file) return;

            let messageToDisplay = userMessage;
            if (file) {
                messageToDisplay = userMessage ? `${userMessage} (File: ${file.name})` : `File: ${file.name}`;
            }
            this.addMessage(messageToDisplay, "user");
            
            this.conversationHistory.push({ role: "user", content: userMessage });
            
            this.userInput.value = "";
            this.fileInput.value = "";
            
            this.showTypingIndicator();
            await this.sendRequestToServer(file);
        }

        /**
         * Mengirim request ke server dengan atau tanpa file.
         */
        async sendRequestToServer(file) {
            let endpoint;
            let body;
            const headers = {};

            if (file) {
                const formData = new FormData();
                if (file.type.startsWith("image/")) {
                    endpoint = "/chat-with-image";
                    formData.append("image", file);
                } else if (file.type.startsWith("audio/")) {
                    endpoint = "/chat-with-audio";
                    formData.append("audio", file);
                } else {
                    endpoint = "/chat-with-document";
                    formData.append("document", file);
                }
                formData.append("messages", JSON.stringify(this.conversationHistory));
                body = formData;
            } else {
                endpoint = "/chat";
                headers["Content-Type"] = "application/json";
                body = JSON.stringify({ messages: this.conversationHistory });
            }

            try {
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: headers,
                    body: body,
                });

                this.hideTypingIndicator();

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.message || `Server error: ${response.status}`);
                }

                const data = await response.json();
                if (data && data.reply) {
                    this.addMessage(data.reply, "bot");
                    this.conversationHistory.push({ role: "model", content: data.reply });
                } else {
                    this.addMessage("Maaf, terjadi kesalahan saat memproses balasan.", "bot");
                }

            } catch (error) {
                this.hideTypingIndicator();
                console.error("Gagal mengirim permintaan:", error);
                this.addMessage(`Error: ${error.message}`, "bot");
            }
        }
        
        /**
         * Menambahkan elemen pesan ke chat box.
         */
        addMessage(text, role) {
            const messageElement = document.createElement("div");
            messageElement.className = `message-bubble ${role}-message`;

            // Cek jika pesan dari bot, parse sebagai Markdown
            // Jika dari user, tampilkan sebagai teks biasa untuk keamanan
            if (role === 'bot') {
                messageElement.innerHTML = marked.parse(text); // Mengubah Markdown ke HTML
            } else {
                messageElement.textContent = text; // Tetap sebagai teks biasa
            }
            
            this.chatBox.appendChild(messageElement);
            this.scrollToBottom();
        }

        showTypingIndicator() {
            // Menggunakan template dari HTML baru Anda
            this.typingIndicatorTemplate.style.display = "block";
            this.chatBox.appendChild(this.typingIndicatorTemplate);
            this.scrollToBottom();
        }

        hideTypingIndicator() {
            this.typingIndicatorTemplate.style.display = "none";
            if (this.typingIndicatorTemplate.parentNode) {
                this.typingIndicatorTemplate.parentNode.removeChild(this.typingIndicatorTemplate);
            }
        }
        
        showWelcomeMessage() {
            setTimeout(() => {
                const welcomeMessage = "Halo! Saya adalah NEO Assistant. Anda bisa mengirim teks, gambar, audio, atau dokumen untuk didiskusikan. Silakan mulai percakapan!";
                this.addMessage(welcomeMessage, "bot");
            }, 500);
        }

        handleEnterKey(e) {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                this.form.dispatchEvent(new Event("submit"));
            }
        }
        
        handleFileSelection() {
            if (this.fileInput.files.length > 0) {
                this.userInput.placeholder = `File dipilih: ${this.fileInput.files[0].name}`;
            } else {
                this.userInput.placeholder = 'Ketik pesan Anda di sini...';
            }
        }

        scrollToBottom() {
            this.chatBox.scrollTop = this.chatBox.scrollHeight;
        }
    }

    // Inisialisasi chatbot
    new ModernChatbot();
});