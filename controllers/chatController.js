import OpenAI from 'openai';
import Chat from '../models/Chat.js';

// ============================================
// 🧪 TESTING MODE CONFIGURATION
// ============================================
// Set to true for FREE testing without OpenAI API
// Set to false to use real OpenAI API (requires credits)
const TESTING_MODE = true;

// Don't create the instance immediately - use lazy initialization
let openaiInstance = null;

const getOpenAI = () => {
  if (!openaiInstance) {
    const apiKey = process.env.OPENAI_API_KEY;
    
    if (!apiKey) {
      console.warn('⚠️  OPENAI_API_KEY is not set in environment variables');
      return null;
    }
    
    console.log('✅ OpenAI client initialized successfully');
    openaiInstance = new OpenAI({ apiKey });
  }
  return openaiInstance;
};

// Mock AI response for testing mode
const getMockResponse = (userMessage) => {
  const responses = [
    `You said: "${userMessage}"`,
    `That's an interesting question! In testing mode, I can only provide mock responses.`,
    `I'm currently in testing mode. To enable real AI:
1. Add OpenAI credits at https://platform.openai.com/account/billing
2. Set TESTING_MODE = false in chatController.js
3. Restart the backend server`,
    `Here's a test response to: "${userMessage}". This demonstrates that your full-stack app is working perfectly! The only missing piece is OpenAI API credits.`,
  ];
  
  // Pick a random response or customize based on message
  const randomIndex = Math.floor(Math.random() * responses.length);
  return responses[randomIndex];
};

// Create new chat
export const createChat = async (req, res) => {
  try {
    const chat = await Chat.create({
      user: req.user._id,
      title: 'New Chat',
      messages: [],
    });

    res.status(201).json(chat);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get all user chats
export const getUserChats = async (req, res) => {
  try {
    const chats = await Chat.find({ user: req.user._id }).sort({ updatedAt: -1 });
    res.json(chats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get single chat
export const getChat = async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id);

    if (chat && chat.user.toString() === req.user._id.toString()) {
      res.json(chat);
    } else {
      res.status(404).json({ message: 'Chat not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Send message and get AI response
export const sendMessage = async (req, res) => {
  try {
    const { chatId, message } = req.body;

    const chat = await Chat.findById(chatId);

    if (!chat || chat.user.toString() !== req.user._id.toString()) {
      return res.status(404).json({ message: 'Chat not found' });
    }

    // Add user message
    chat.messages.push({
      role: 'user',
      content: message,
    });

    let aiResponse;

    // ============================================
    // 🧪 TESTING MODE vs REAL MODE
    // ============================================
    if (TESTING_MODE) {
      // FREE TESTING MODE - No OpenAI API call
      console.log('🧪 TESTING MODE: Using mock response');
      console.log(`📝 User message: "${message}"`);
      
      // Simulate thinking delay (like real AI)
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      aiResponse = getMockResponse(message);
      
      console.log(`🤖 Mock response: "${aiResponse.substring(0, 50)}..."`);
      
    } else {
      // REAL MODE - Use OpenAI API
      console.log('🚀 REAL MODE: Calling OpenAI API');
      
      try {
        const openai = getOpenAI();
        
        if (!openai) {
          throw new Error('OpenAI client not initialized. Check your API key.');
        }

        // Prepare messages for OpenAI
        const messages = chat.messages.map(msg => ({
          role: msg.role,
          content: msg.content,
        }));

        // Get AI response
        const completion = await openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          messages: messages,
          max_tokens: 1000,
          temperature: 0.7,
        });

        aiResponse = completion.choices[0].message.content;
        console.log('✅ OpenAI API call successful');
        
      } catch (openaiError) {
        console.error('❌ OpenAI API Error:', openaiError.message);
        
        // Handle specific OpenAI errors
        if (openaiError.status === 429) {
          return res.status(500).json({ 
            message: '⚠️ OpenAI quota exceeded. Please add credits at https://platform.openai.com/account/billing or enable TESTING_MODE in chatController.js' 
          });
        }
        
        if (openaiError.status === 401) {
          return res.status(500).json({ 
            message: '⚠️ Invalid OpenAI API key. Please check your OPENAI_API_KEY in .env file' 
          });
        }
        
        return res.status(500).json({ 
          message: `OpenAI Error: ${openaiError.message}` 
        });
      }
    }

    // Add AI response
    chat.messages.push({
      role: 'assistant',
      content: aiResponse,
    });

    // Update title if first message
    if (chat.messages.length === 2) {
      chat.title = message.substring(0, 50);
    }

    await chat.save();

    res.json(chat);
    
  } catch (error) {
    console.error('❌ Send Message Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// Delete chat
export const deleteChat = async (req, res) => {
  try {
    const chat = await Chat.findById(req.params.id);

    if (chat && chat.user.toString() === req.user._id.toString()) {
      await chat.deleteOne();
      res.json({ message: 'Chat deleted' });
    } else {
      res.status(404).json({ message: 'Chat not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};