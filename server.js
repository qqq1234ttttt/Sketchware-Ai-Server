const express = require('express');
const app = express();

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

// GROQ_KEY_1 -> "Key 1", GROQ_KEY_2 -> "Key 2" စသဖြင့် နာမည်နှင့်တကွ ရှာဖတ်ခြင်း
function getApiKeysWithNames() {
  const keyList = [];
  const sortedEntries = Object.entries(process.env).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [envName, envValue] of sortedEntries) {
    if (envName.startsWith('GROQ_KEY_') && envValue && envValue.trim().length > 0) {
      const label = envName.replace('GROQ_KEY_', 'Key ');
      keyList.push({ label: label, key: envValue.trim() });
    }
  }
  return keyList;
}

async function translateText(text, sl, tl) {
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
  return text;
}

app.get('/', (req, res) => {
  const keys = getApiKeysWithNames();
  res.send(`KMT AI Server v8 (Active Key Tracker + AI Image Gen + Vision!) - Active Keys: ${keys.length}`);
});

app.post('/chat', async (req, res) => {
  const userMessage = req.body.message || "";
  const imageBase64 = req.body.image || null;
  const fileName = req.body.fileName || "";
  const fileContent = req.body.fileContent || "";
  const chatHistory = Array.isArray(req.body.history) ? req.body.history : [];

  const apiKeys = getApiKeysWithNames();
  if (apiKeys.length === 0) {
    return res.json({ reply: "KMT Server တွင် Key မထည့်ရသေးပါ။", usedKey: "None" });
  }

  const lowerMsg = userMessage.toLowerCase();

  // =========================================================================
  // ၁။ AI ပုံထုတ်ပေးရန် ခိုင်းခြင်း ရှိ/မရှိ စစ်ဆေးခြင်း (Image Generation)
  // =========================================================================
  const isImageGenRequest = !imageBase64 && (
    userMessage.includes('ပုံဆွဲ') ||
    userMessage.includes('ပုံထုတ်') ||
    userMessage.includes('ပုံဖန်တီး') ||
    userMessage.includes('ပုံလေး') ||
    userMessage.includes('ပုံတစ်ပုံ') ||
    userMessage.includes('ပုံ') ||
    lowerMsg.includes('draw ') ||
    lowerMsg.includes('generate image') ||
    lowerMsg.includes('create image')
  );

  if (isImageGenRequest) {
    try {
      // မြန်မာလို ခိုင်းထားပါက AI Image အတွက် အင်္ဂလိပ် Prompt ပြောင်းလဲခြင်း
      const englishPrompt = await translateText(userMessage, 'my', 'en');
      const cleanPrompt = englishPrompt.replace(/draw|generate image|create image|picture of|image of/gi, '').trim() || "cute cat digital art";
      const seed = Math.floor(Math.random() * 100000);
      const pollinationsHost = "https://pollinations.ai";
      const generatedImageUrl = pollinationsHost + "/prompt/" + encodeURIComponent(cleanPrompt) + "?width=768&height=768&nologo=true&seed=" + seed;

      return res.json({
        reply: "KMT AI စနစ်မှ ပုံကို ဖန်တီးပေးလိုက်ပါပြီခင်ဗျာ 🎨",
        generatedImageUrl: generatedImageUrl,
        usedKey: "KMT Art Engine"
      });
    } catch (e) {
      return res.json({ reply: "ပုံဖန်တီးရာတွင် အခက်အခဲရှိနေပါသည်။ ခဏအကြာမှ ပြန်ကြိုးစားပါ။", usedKey: "None" });
    }
  }

  const shuffledKeys = apiKeys.sort(() => 0.5 - Math.random());
  const groqUrl = "https://api.groq.com/openai/v1/chat/completions";

  // =========================================================================
  // ၂။ ပုံ (Image) ဖတ်ခိုင်းခြင်း (Vision + Auto Translate)
  // =========================================================================
  if (imageBase64) {
    const formattedImage = imageBase64.startsWith('data:image')
      ? imageBase64
      : `data:image/jpeg;base64,${imageBase64}`;

    const userQuestion = userMessage.trim().length > 0
      ? `The user asks in Burmese: "${userMessage}". Answer this question clearly and politely in natural English based on the image.`
      : "Describe what is shown in this image clearly, concisely, and naturally in English (2 to 4 sentences).";

    for (const item of shuffledKeys) {
      try {
        const visionRes = await fetch(groqUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${item.key}`,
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
          const burmeseReply = await translateText(englishReply, 'en', 'my');
          return res.json({ reply: burmeseReply, usedKey: item.label });
        }
      } catch (error) {
        continue;
      }
    }
    return res.json({ reply: "လက်ရှိ KMT စနစ် ပုံဖတ်မှု Key Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။", usedKey: "Limit" });
  }

  // =========================================================================
  // ၃။ စာသား နှင့် ဖိုင် (Chat Memory + Creator Profile)
  // =========================================================================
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

  const messagesPayload = [
    {
      role: 'system',
      content: `You are KMT, a smart, helpful, and polite AI assistant created by Kyaw Min Tun (ကျော်မင်းထွန်း).
CRITICAL RULES:
1. Always understand the conversation history and context.
2. Always reply in natural, fluent Burmese unless asked otherwise.
3. When writing HTML/JS code requiring sound or music, NEVER use fake external files like "birthday.mp3"; generate real playable sound using JavaScript Web Audio API.${creatorKnowledge}`
    }
  ];

  for (const h of chatHistory) {
    if (h && h.role && h.content) {
      messagesPayload.push({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: String(h.content)
      });
    }
  }

  messagesPayload.push({
    role: 'user',
    content: finalUserContent
  });

  for (const item of shuffledKeys) {
    try {
      const response = await fetch(groqUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${item.key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: messagesPayload
        })
      });

      const data = await response.json();
      if (response.ok && data.choices && data.choices[0]?.message?.content) {
        return res.json({ reply: data.choices[0].message.content.trim(), usedKey: item.label });
      }
    } catch (error) {
      continue;
    }
  }

  res.json({ reply: "လက်ရှိ KMT စနစ် Key Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။", usedKey: "Limit" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`KMT Server v8 running on port ${PORT}`));
