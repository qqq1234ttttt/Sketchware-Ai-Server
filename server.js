const express = require('express');
const app = express();
app.use(express.json());

// Render ရဲ့ Environment Variables ထဲက GROQ_KEY_1, GROQ_KEY_2, GROQ_KEY_3... အားလုံးကို အလိုအလျောက် ရှာဖတ်ခြင်း
function getApiKeys() {
  const keys = [];
  for (const [envName, envValue] of Object.entries(process.env)) {
    if (envName.startsWith('GROQ_KEY_') && envValue && envValue.trim().length > 0) {
      keys.push(envValue.trim());
    }
  }
  return keys;
}

// Server အလုပ်လုပ်/မလုပ် နှင့် Key ဘယ်နှစ်ခု ချိတ်ထားလဲ စစ်ဆေးရန်
app.get('/', (req, res) => {
  const keys = getApiKeys();
  res.send(`KMT AI Server is Running! (Active Keys: ${keys.length})`);
});

// Sketchware App မှ စာပို့မေးမြန်းရန်
app.post('/chat', async (req, res) => {
  const userMessage = req.body.message || "မင်္ဂလာပါ";
  const apiKeys = getApiKeys();

  if (apiKeys.length === 0) {
    return res.json({ reply: "Render Server တွင် GROQ_KEY_1 မထည့်ရသေးပါ။" });
  }

  // Key များကို ကျပန်း (Random) အစီအစဉ် စီခြင်း (ဝန်မပိစေရန်)
  const shuffledKeys = apiKeys.sort(() => 0.5 - Math.random());

  // Key တစ်ခု Limit ပြည့်သွားပါက နောက် Key တစ်ခုသို့ အလိုအလျောက် ပြောင်းသုံးမည်
  for (const key of shuffledKeys) {
    try {
            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {

        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: 'You are KMT, a helpful and polite AI assistant.' },
            { role: 'user', content: userMessage }
          ]
        })
      });

      const data = await response.json();
      if (response.ok && data.choices && data.choices[0]?.message?.content) {
        return res.json({ reply: data.choices[0].message.content.trim() });
      }
    } catch (error) {
      continue; // ယခု Key Error တက်လျှင် (သို့မဟုတ်) Token ကုန်သွားလျှင် နောက် Key တစ်ခု ဆက်စမ်းမည်
    }
  }

  res.json({ reply: "လက်ရှိ API Key အားလုံး Token Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`KMT Server running on port ${PORT}`));
