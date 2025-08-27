// Import necessary modules
const express = require('express');
const multer = require('multer');
const axios = require('axios');
const path = require('path');
const dotenv = require('dotenv');
const FormData = require('form-data'); // Import FormData

// Load environment variables from .env file
dotenv.config();

// Initialize Express app
const app = express();
const port = 3000;

// Configure multer for file uploads
const upload = multer({ storage: multer.memoryStorage() });

// Get API keys and URLs from environment variables
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

// Check if environment variables are loaded correctly
if (!OPENAI_API_KEY) {
  console.error("Error: La clave de la API de OpenAI no está definida en el archivo .env");
  process.exit(1);
}

if (!N8N_WEBHOOK_URL) {
  console.error("Error: La URL del Webhook de n8n no está definida en el archivo .env");
  process.exit(1);
}

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint for audio transcription and webhook
app.post('/api/transcribe-and-send', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded.' });
    }

    // Call OpenAI API for transcription
    const transcriptionFormData = new FormData();
    transcriptionFormData.append('file', req.file.buffer, {
      filename: 'audio.webm',
      contentType: req.file.mimetype,
    });
    transcriptionFormData.append('model', 'whisper-1');

    const openaiResponse = await axios.post(
      'https://api.openai.com/v1/audio/transcriptions',
      transcriptionFormData,
      {
        headers: {
          ...transcriptionFormData.getHeaders(),
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        },
      }
    );

    const translatedText = openaiResponse.data.text;

    // Prepare webhook body
    const webhookBody = {
      message: translatedText,
      objectType: '0-1', // Example
      recordId: '149307403417', // Example
      source: 'hubspot-custom-card',
      timestamp: new Date().toISOString(),
    };

    // Send data to n8n webhook
     const n8nResponse = await axios.post(N8N_WEBHOOK_URL, webhookBody, {
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Send successful response to the client
    res.status(200).json({
      transcription: translatedText,
      webhook_response: n8nResponse.data,
    });

  } catch (error) {
    console.error('Server error:', error.response ? error.response.data : error.message);
    res.status(500).json({
      error: 'An error occurred on the server',
      details: error.response ? error.response.data : error.message,
    });
  }
});

// Start the server
app.listen(port, () => {
  console.log(`Node.js server listening on http://localhost:${port}`);
});