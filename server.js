const express = require('express');
const app = express();

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

function getApiKeys() {
  const keys = [];
  for (const [envName, envValue] of Object.entries(process.env)) {
    if (envName.startsWith('GROQ_KEY_') && envValue && envValue.trim().length > 0) {
      keys.push(envValue.trim());
    }
  }
  return keys;
}

app.get('/', (req, res) => {
  const keys = getApiKeys();
  res.send(`KMT AI Server v4 (Natural Burmese + Creator Profile!) - Active Keys: ${keys.length}`);
});

app.post('/chat', async (req, res) => {
  const userMessage = req.body.message || "";
  const imageBase64 = req.body.image || null;
  const fileName = req.body.fileName || "";
  const fileContent = req.body.fileContent || "";

  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) {
    return res.json({ reply: "KMT Server တွင် Key မထည့်ရသေးပါ။" });
  }

  // ဖန်တီးသူ ကျော်မင်းထွန်း (KMT) အကြောင်း စစ်ဆေးခြင်း
  const lowerMsg = userMessage.toLowerCase();
  const isCreatorQuery =
    lowerMsg.includes('kmt') ||
    lowerMsg.includes('kyaw min tun') ||
    userMessage.includes('ကျော်မင်းထွန်း') ||
    userMessage.includes('ရီးစား') ||
    userMessage.includes('ရည်းစား') ||
    userMessage.includes('ချစ်သူ') ||
    userMessage.includes('ဖန်တီး');

  const creatorKnowledge = isCreatorQuery
    ? `\n\n[Creator Profile]:
- Name: ကျော်မင်းထွန်း (Kyaw Min Tun - KMT)
- Hometown: မြန်မာနိုင်ငံ၊ မကွေးတိုင်းဒေသကြီး၊ ချောက်မြို့ (Chauk) ဇာတိ။
- About: KMT AI Assistant App ကို ဖန်တီးသူဖြစ်ပြီး Android App ဖန်တီးခြင်း၊ Photoshop နှင့် နည်းပညာပိုင်းကို ဝါသနာပါသူ ဖြစ်ပါသည်။
- Contact: Telegram (@kyawmintunchk), TikTok (kmt.coder), Phone/Viber (09401565816).
- Girlfriend/Love Rule: If asked about his girlfriend or love life (ရီးစား/ရည်းစား/ချစ်သူ), reply playfully: "အဲဒါတော့ မပြောရဲဘူးခင်ဗျာ ဆရာသမားကို ကြောက်ရတယ် 😁 ဆရာ့ခွင့်ပြုချက်ရရင်တော့ အကုန်ပြောပြမယ်၊ ကျွန်တော် အကုန်သိတယ် သူ့ငယ်ချစ်ဦးကအစ အကုန်လေ့လာထားတာပါ!"`
    : "";

  const selectedModel = imageBase64
    ? 'meta-llama/llama-4-maverick-17b-128e-instruct'
    : 'openai/gpt-oss-120b';

  let finalUserContent;

  if (imageBase64) {
    const promptText = userMessage.trim().length > 0
      ? userMessage
      : "ဒီပုံထဲမှာ ဘာတွေပါလဲ ရိုးရိုးရှင်းရှင်း ရှင်းပြပေးပါ။";

    const formattedImage = imageBase64.startsWith('data:image')
      ? imageBase64
      : `data:image/jpeg;base64,${imageBase64}`;

    finalUserContent = [
      { type: 'text', text: promptText },
      { type: 'image_url', image_url: { url: formattedImage } }
    ];
  } else if (fileContent.trim().length > 0) {
    const promptText = userMessage.trim().length > 0
      ? userMessage
      : "ဒီဖိုင်ထဲက အကြောင်းအရာကို အကျဉ်းချုပ် ရှင်းပြပေးပါ။";
    finalUserContent = `[ဖိုင်အမည်: ${fileName}]\n\n${fileContent}\n\nမေးခွန်း: ${promptText}`;
  } else {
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
            {
              role: 'system',
              content: `You are KMT, a friendly and smart AI assistant created by Kyaw Min Tun (ကျော်မင်းထွန်း). 
CRITICAL LANGUAGE RULE: Reply in simple, natural, everyday spoken Burmese (Myanmar language). Keep sentences short, clear, and easy to understand like a real Burmese person talking. NEVER use weird literal translations or overly complex words.${creatorKnowledge}`
            },
            {
              role: 'user',
              content: finalUserContent
            }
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
app.listen(PORT, () => console.log(`KMT Server v4 running on port ${PORT}`));
