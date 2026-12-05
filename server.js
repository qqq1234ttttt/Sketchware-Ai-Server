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

// အင်္ဂလိပ်စာမှ မြန်မာဘာသာသို့ ၁၀၀% မှန်ကန်စွာ ပြန်ဆိုပေးသည့် Function (API Key မလိုပါ)
async function translateToBurmese(englishText) {
  try {
    const translateHost = "https://translate.googleapis.com";
    const url = translateHost + "/translate_a/single?client=gtx&sl=en&tl=my&dt=t&q=" + encodeURIComponent(englishText);
    const res = await fetch(url);
    const data = await res.json();
    if (data && data[0]) {
      return data[0].map(item => item[0]).join('');
    }
  } catch (e) {
    console.error("Translate error:", e);
  }
  return englishText; // ဘာသာပြန်မအားပါက မူရင်း အင်္ဂလိပ်စာအတိုင်း ပြန်ပေးမည်
}
app.get('/', (req, res) => {
  const keys = getApiKeys();
  res.send(`KMT AI Server v7 (Chat Memory + Vision + Creator Profile!) - Active Keys: ${keys.length}`);
});

app.post('/chat', async (req, res) => {
  const userMessage = req.body.message || "";
  const imageBase64 = req.body.image || null;
  const fileName = req.body.fileName || "";
  const fileContent = req.body.fileContent || "";
  const chatHistory = Array.isArray(req.body.history) ? req.body.history : [];

  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) {
    return res.json({ reply: "KMT Server တွင် Key မထည့်ရသေးပါ။" });
  }

  const shuffledKeys = apiKeys.sort(() => 0.5 - Math.random());

  // ၁။ ပုံ (Image) ပါလာပါက -> Qwen ဖြင့် ဖတ်ပြီး Google Translate ဖြင့် မြန်မာပြန်မည်
  if (imageBase64) {
    const formattedImage = imageBase64.startsWith('data:image')
      ? imageBase64
      : `data:image/jpeg;base64,${imageBase64}`;

    const userQuestion = userMessage.trim().length > 0
      ? `The user asks in Burmese: "${userMessage}". Answer this question clearly and politely in natural English based on the image.`
      : "Describe what is shown in this image clearly, concisely, and naturally in English (2 to 4 sentences).";

    const groqUrl = "https://groq.com";
    for (const key of shuffledKeys) {
      try {
        const visionRes = await fetch(groqUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${key}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'qwen/qwen3.8-27b',
            temperature: 0.3,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: userQuestion },
                  { type: 'image_url', image_url: { url: formattedImage } }
                ]
              }
            ]
          })
        });

        const visionData = await visionRes.json();
        if (visionRes.ok && visionData.choices && visionData.choices[0]?.message?.content) {
          const englishReply = visionData.choices[0].message.content.trim();
          const burmeseReply = await translateToBurmese(englishReply);
          return res.json({ reply: burmeseReply });
        }
      } catch (error) {
        continue;
      }
    }
    return res.json({ reply: "လက်ရှိ KMT စနစ် ပုံဖတ်မှု Key Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။" });
  }

  // ၂။ စာသား နှင့် ဖိုင် (Chat Memory ပါဝင်သည်)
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
- Girlfriend/Love Rule: If asked about his girlfriend or love life (ရီးစား/ရည်းစား/ချစ်သူ), reply playfully in Burmese: "အဲဒါတော့ မပြောရဲဘူးခင်ဗျာ ဆရာသမားကို ကြောက်ရတယ် 😁 ဆရာ့ခွင့်ပြုချက်ရရင်တော့ အကုန်ပြောပြမယ်၊ ကျွန်တော် အကုန်သိတယ် သူ့ငယ်ချစ်ဦးကအစ အကုန်လေ့လာထားတာပါ!"`
    : "";

  let finalUserContent;
  if (fileContent.trim().length > 0) {
    const promptText = userMessage.trim().length > 0
      ? userMessage
      : "ဒီဖိုင်ထဲက အကြောင်းအရာကို အကျဉ်းချုပ် ရှင်းပြပေးပါ။";
    finalUserContent = `[ဖိုင်အမည်: ${fileName}]\n\n${fileContent}\n\nမေးခွန်း: ${promptText}`;
  } else {
    finalUserContent = userMessage || "မင်္ဂလာပါ";
  }

  // System Prompt + Chat History + Current Message ပေါင်းစပ်ခြင်း
  const messagesPayload = [
    {
      role: 'system',
      content: `You are KMT, a smart, helpful, and polite AI assistant created by Kyaw Min Tun (ကျော်မင်းထွန်း).
CRITICAL RULES:
1. Always understand the conversation history and context. When the user asks to modify, fix, or update previous code or answers, directly apply the changes to the previous output.
2. Always reply in natural, fluent Burmese unless asked otherwise.
3. When writing HTML/JS code requiring sound or music, NEVER use fake external files like "birthday.mp3"; generate real playable sound using JavaScript Web Audio API.${creatorKnowledge}`
    }
  ];

  // အရှေ့က စကားဝိုင်းဟောင်းများ ထည့်သွင်းခြင်း
  for (const h of chatHistory) {
    if (h && h.role && h.content) {
      messagesPayload.push({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: String(h.content)
      });
    }
  }

  // လက်ရှိ မေးခွန်းအသစ် ထည့်သွင်းခြင်း
  messagesPayload.push({
    role: 'user',
    content: finalUserContent
  });

  const groqUrl = "https://api.groq.com/openai/v1/chat/completions";
  for (const key of shuffledKeys) {
    try {
      const response = await fetch(groqUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: messagesPayload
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
app.listen(PORT, () => console.log(`KMT Server v7 running on port ${PORT}`));
          
