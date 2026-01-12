const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const ASSEMBLYAI_API_KEY = process.env.ASSEMBLYAI_API_KEY;
const ASSEMBLYAI_UPLOAD_URL = 'https://api.assemblyai.com/v2/upload';
const ASSEMBLYAI_TRANSCRIPT_URL = 'https://api.assemblyai.com/v2/transcript';

async function retryRequest(requestFn, maxRetries = 3, initialDelay = 1000) {
  let lastError;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error;
      
      const isNetworkError = 
        error.code === 'ECONNRESET' ||
        error.code === 'ETIMEDOUT' ||
        error.code === 'ECONNREFUSED' ||
        error.code === 'ENOTFOUND' ||
        error.message.includes('ECONNRESET') ||
        error.message.includes('ETIMEDOUT') ||
        error.message.includes('Network Error');
      
      if (!isNetworkError || attempt === maxRetries - 1) {
        throw error;
      }
      
      const delay = initialDelay * Math.pow(2, attempt);
      console.log(`  ⚠️  Network error (attempt ${attempt + 1}/${maxRetries}), retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
}

async function transcribe(audioPath) {
  try {
    console.log('🎤 Starting transcription with AssemblyAI...');
    
    if (!ASSEMBLYAI_API_KEY) {
      throw new Error('ASSEMBLYAI_API_KEY not set in .env file');
    }

    console.log('  → Uploading audio file...');
    
    if (!fs.existsSync(audioPath)) {
      throw new Error('Audio file not found: ' + audioPath);
    }
    
    const stats = fs.statSync(audioPath);
    if (stats.size === 0) {
      throw new Error('Audio file is empty');
    }
    
    const filename = audioPath.split('/').pop();
    const ext = filename.split('.').pop().toLowerCase();
    const mimeTypes = {
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'm4a': 'audio/mp4',
      'mp4': 'audio/mp4',
      'webm': 'audio/webm',
      'ogg': 'audio/ogg',
      'flac': 'audio/flac',
      'aac': 'audio/aac'
    };
    const contentType = mimeTypes[ext] || 'audio/mpeg';
    
    const audioData = fs.readFileSync(audioPath);
    const formData = new FormData();
    formData.append('file', audioData, {
      filename: filename,
      contentType: contentType
    });

    const uploadResponse = await retryRequest(() => 
      axios.post(
        ASSEMBLYAI_UPLOAD_URL,
        formData,
        {
          headers: {
            'authorization': ASSEMBLYAI_API_KEY,
            ...formData.getHeaders()
          },
          timeout: 300000,
          maxContentLength: Infinity,
          maxBodyLength: Infinity
        }
      )
    );

    const uploadUrl = uploadResponse.data.upload_url;
    if (!uploadUrl) {
      throw new Error('Failed to upload audio file to AssemblyAI');
    }
    console.log('  ✅ Audio uploaded');
    console.log('  → Starting transcription with language detection and speaker diarization...');
    const transcriptResponse = await retryRequest(() =>
      axios.post(
        ASSEMBLYAI_TRANSCRIPT_URL,
        {
          audio_url: uploadUrl,
          language_detection: true,
          speaker_labels: true
        },
        {
          headers: {
            'authorization': ASSEMBLYAI_API_KEY,
            'content-type': 'application/json'
          },
          timeout: 30000
        }
      )
    );

    const transcriptId = transcriptResponse.data.id;
    if (!transcriptId) {
      throw new Error('Failed to start transcription job');
    }
    console.log(`  ✅ Transcription job started (ID: ${transcriptId})`);

    console.log('  → Waiting for transcription to complete...');
    let status = 'queued';
    let attempts = 0;
    const maxAttempts = 120;
    let statusResponse;
    let consecutiveNetworkErrors = 0;
    const maxConsecutiveErrors = 5;

    while (status !== 'completed' && status !== 'error' && attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 5000));

      try {
        statusResponse = await retryRequest(() =>
          axios.get(
            `${ASSEMBLYAI_TRANSCRIPT_URL}/${transcriptId}`,
            {
              headers: {
                'authorization': ASSEMBLYAI_API_KEY
              },
              timeout: 30000
            }
          ), 3, 1000
        );

        status = statusResponse.data.status;
        attempts++;
        consecutiveNetworkErrors = 0;

        if (status === 'processing' || status === 'queued') {
          process.stdout.write('.');
        }
      } catch (error) {
        consecutiveNetworkErrors++;
        
        if (consecutiveNetworkErrors >= maxConsecutiveErrors) {
          throw new Error(`Too many consecutive network errors (${maxConsecutiveErrors}). Last error: ${error.message}`);
        }
        
        console.log(`  ⚠️  Polling error (${consecutiveNetworkErrors}/${maxConsecutiveErrors}), continuing...`);
        attempts++;
      }
    }

    console.log('');

    if (status !== 'completed') {
      if (status === 'error') {
        throw new Error('Transcription failed: ' + (statusResponse?.data?.error || 'Unknown error'));
      }
      throw new Error('Transcription timed out after 10 minutes');
    }

    const finalResponse = await retryRequest(() =>
      axios.get(
        `${ASSEMBLYAI_TRANSCRIPT_URL}/${transcriptId}`,
        {
          headers: {
            'authorization': ASSEMBLYAI_API_KEY
          },
          timeout: 30000
        }
      )
    );

    const transcriptText = finalResponse.data.text;
    if (!transcriptText || transcriptText.trim().length === 0) {
      throw new Error('No transcript text in response from AssemblyAI');
    }

    const detectedLanguage = finalResponse.data.language_code || 'en';
    
    const utterances = finalResponse.data.utterances || [];
    
    const speakerMap = {};
    if (utterances.length > 0) {
      const uniqueSpeakers = [...new Set(utterances.map(u => u.speaker))].sort();
      uniqueSpeakers.forEach((speaker, idx) => {
        speakerMap[speaker] = idx === 0 ? 'Agent' : 'Customer';
      });
    }
    
    const formattedSegments = utterances.map(utterance => ({
      speaker: speakerMap[utterance.speaker] || `Speaker ${utterance.speaker}`,
      text: utterance.text || '',
      start: Math.round((utterance.start || 0) / 1000),
      end: Math.round((utterance.end || 0) / 1000),
      confidence: utterance.confidence
    }));
    
    console.log(`✅ Transcription completed! Detected language: ${detectedLanguage}, ${formattedSegments.length} segments with ${Object.keys(speakerMap).length} speakers`);
    
    return {
      text: transcriptText.trim(),
      language: detectedLanguage,
      segments: formattedSegments,
      speakerMap: speakerMap
    };
    
  } catch (error) {
    console.error('❌ AssemblyAI transcription error:', error.message);
    
    if (error.response?.status === 401 || error.response?.status === 403) {
      throw new Error('Invalid AssemblyAI API key. Check ASSEMBLYAI_API_KEY in .env');
    }
    
    if (error.response?.status === 429) {
      throw new Error('AssemblyAI API rate limit exceeded. Please wait a moment and try again.');
    }
    
    if (error.response?.status === 402 || error.message.includes('quota') || error.message.includes('credits')) {
      throw new Error('AssemblyAI free tier quota exceeded (5 hours/month). Check usage at https://www.assemblyai.com/app/usage');
    }
    
    throw new Error('Failed to transcribe audio: ' + error.message);
  }
}

module.exports = { transcribe };
