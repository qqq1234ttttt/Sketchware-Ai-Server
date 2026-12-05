const express = require('express');
const app = express();

// ပုံ (Base64) နှင့် ဖိုင်ဆိုဒ်ကြီးများ လက်ခံနိုင်ရန် 15MB အထိ တိုးမြှင့်ထားခြင်း
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

// Render ရဲ့ Environment Variables ထဲက GROQ_KEY_1, GROQ_KEY_2... အားလုံးကို ရှာဖတ်ခြင်း
function getApiKeys() {
  const keys = [];
  for (const [envName, envValue] of Object.entries(process.env)) {
    if (envName.startsWith('GROQ_KEY_') && envValue && envValue.trim().length > 0) {
      keys.push(envValue.trim());
    }
  }
  return keys;
}

// Server အခြေအနေ စစ်ဆေးရန်
app.get('/', (req, res) => {
  const keys = getApiKeys();
  res.send(`KMT AI Server v2 (Text, Image & File Ready!) - Active Keys: ${keys.length}`);
});

// Sketchware App မှ စာ၊ ပုံ (သို့မဟုတ်) ဖိုင် ပို့မေးမြန်းရန်
app.post('/chat', async (req, res) => {
  const userMessage = req.body.message || "";
  const imageBase64 = req.body.image || null; // App မှ ပို့လိုက်သော ပုံ (Base64)
  const fileName = req.body.fileName || "";    // ဖိုင်နာမည် (ဥပမာ- test.txt)
  const fileContent = req.body.fileContent || ""; // ဖိုင်ထဲမှ စာသားများ

  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) {
    return res.json({ reply: "KMT Server တွင် Key မထည့်ရသေးပါ။" });
  }

  // မော်ဒယ် ရွေးချယ်ခြင်း (ပုံပါလျှင် Vision Model သုံးမည်၊ မပါလျှင် Text Model သုံးမည်)
  const selectedModel = imageBase64 
    ? 'meta-llama/llama-4-scout-17b-16e-instruct' 
    : 'openai/gpt-oss-120b';

  // AI ထံ ပို့မည့် Message ပုံစံ တည်ဆောက်ခြင်း
  let finalUserContent;

  if (imageBase64) {
    // ပုံ ပါလာသည့်အခါ Multimodal Format ဖြင့် ပို့ခြင်း
    const promptText = userMessage.trim().length > 0 
      ? userMessage 
      : "ဒီပုံထဲမှာ ဘာတွေပါလဲ အသေးစိတ် ရှင်းပြပေးပါ။";

    // Base64 တွင် data:image/... prefix မပါလာပါက အလိုအလျောက် ထည့်ပေးခြင်း
    const formattedImage = imageBase64.startsWith('data:image') 
      ? imageBase64 
      : `data:image/jpeg;base64,${imageBase64}`;

    finalUserContent = [
      { type: 'text', text: promptText },
      { type: 'image_url', image_url: { url: formattedImage } }
    ];
  } else if (fileContent.trim().length > 0) {
    // စာသားဖိုင် ပါလာသည့်အခါ ဖိုင်အကြောင်းအရာနှင့် မေးခွန်းကို ပေါင်းစပ်ပို့ခြင်း
    const promptText = userMessage.trim().length > 0 
      ? userMessage 
      : "ဒီဖိုင်ထဲက အကြောင်းအရာကို အကျဉ်းချုပ် ရှင်းပြပေးပါ။";

    finalUserContent = `[ဖိုင်အမည်: ${fileName}]\n\nဖိုင်အတွင်းမှ အချက်အလက်များ:\n"""\n${fileContent}\n"""\n\nမေးခွန်း: ${promptText}`;
  } else {
    // သာမန် စာသားသီးသန့် မေးမြန်းခြင်း
    finalUserContent = userMessage || "မင်္ဂလာပါ";
  }

  const shuffledKeys = apiKeys.sort(() => 0.5 - Math.random());

  for (const key of shuffledKeys) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: [
            { role: 'system', content: 'You are KMT, a helpful and polite AI assistant. Reply in Burmese unless asked otherwise.' },
            { role: 'user', content: finalUserContent }
          ]
        })
      });

      const data = await response.json();
      if (response.ok && data.choices && data.choices[0]?.message?.content) {
        return res.json({ reply: data.choices[0].message.content.trim() });
      }
    } catch (error) {
      continue;
    }
  }

  res.json({ reply: "လက်ရှိ KMT စနစ် Key Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`KMT Server v2 running on port ${PORT}`));
