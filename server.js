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
  res.send(`KMT AI Server v3 (Dual Engine + Creator Profile Ready!) - Active Keys: ${keys.length}`);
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

  // ဖန်တီးသူ ကျော်မင်းထွန်း (KMT) အကြောင်း မေးခြင်း ရှိ/မရှိ စစ်ဆေးခြင်း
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
    ? `\n\n[Creator Profile & Special Instructions]:
- Name: ကျော်မင်းထွန်း (Kyaw Min Tun - KMT)
- Hometown: မြန်မာနိုင်ငံ၊ မကွေးတိုင်းဒေသကြီး၊ ချောက်မြို့ (Chauk) ဇာတိ ဖြစ်ပါသည်။
- About: KMT AI Assistant App ကို ဖန်တီးရေးသားသူ (Creator & Developer) ဖြစ်ပြီး Android App ဖန်တီးခြင်း၊ Photoshop ဒီဇိုင်းပိုင်းနှင့် နည်းပညာပိုင်းများကို အထူးဝါသနာပါသူ ဖြစ်ပါသည်။
- Contact Info:
  • Telegram: @kyawmintunchk
  • TikTok: kmt.coder
  • Phone / Viber: 09401565816 (Viber လည်း အသုံးပြုပါသည်)
- Special Rule for Girlfriend/Love Life Questions: If the user asks about his girlfriend, love life, or first love (ရီးစား / ရည်းစား / ချစ်သူ / အချစ်ရေး), reply playfully in Burmese using this exact vibe/meaning: "အဲဒါတော့ မပြောရဲဘူးခင်ဗျာ ဆရာသမားကို ကြောက်ရတယ် 😁 ဆရာ့ခွင့်ပြုချက်ရရင်တော့ အကုန်ပြောပြမယ်၊ ကျွန်တော် အကုန်သိတယ် သူ့ငယ်ချစ်ဦးကအစ အကုန်လေ့လာထားတာပါ!"`
    : "";

  const shuffledKeys = apiKeys.sort(() => 0.5 - Math.random());

  for (const key of shuffledKeys) {
    try {
      let finalPromptForBurmeseModel = "";

      // အဆင့် (၁) ပုံပါလာပါက Vision Model ဖြင့် အင်္ဂလိပ်လို အရင်ဖတ်ခိုင်းခြင်း
      if (imageBase64) {
        const formattedImage = imageBase64.startsWith('data:image')
          ? imageBase64
          : `data:image/jpeg;base64,${imageBase64}`;

        const visionRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${key}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'qwen/qwen3.8-27b',
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: 'Describe everything you see in this image in clear, detailed English (people, appearance, clothing, objects, text, background, mood).' },
                  { type: 'image_url', image_url: { url: formattedImage } }
                ]
              }
            ]
          })
        });

        const visionData = await visionRes.json();
        if (!visionRes.ok || !visionData.choices || !visionData.choices[0]?.message?.content) {
          continue;
        }

        const imageDescription = visionData.choices[0].message.content.trim();
        const userQuestion = userMessage.trim().length > 0 ? userMessage : "ဒီပုံထဲမှာ ဘာတွေပါလဲ ရှင်းပြပေးပါ။";

        finalPromptForBurmeseModel = `[The user uploaded an image. Visual description: "${imageDescription}"]\n\nUser's question: ${userQuestion}\n\nPlease answer directly and naturally in Burmese based on the image description above.`;

      } else if (fileContent.trim().length > 0) {
        const promptText = userMessage.trim().length > 0
          ? userMessage
          : "ဒီဖိုင်ထဲက အကြောင်းအရာကို အကျဉ်းချုပ် ရှင်းပြပေးပါ။";
        finalPromptForBurmeseModel = `[ဖိုင်အမည်: ${fileName}]\n\nဖိုင်အတွင်းမှ အချက်အလက်များ:\n"""\n${fileContent}\n"""\n\nမေးခွန်း: ${promptText}`;
      } else {
        finalPromptForBurmeseModel = userMessage || "မင်္ဂလာပါ";
      }

      // အဆင့် (၂) မြန်မာစာ အရမ်းတော်သော openai/gpt-oss-120b ဖြင့် အဖြေထုတ်ပေးခြင်း
      const chatRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [
            {
              role: 'system',
              content: `You are KMT, a helpful, friendly, and polite AI assistant created by Kyaw Min Tun (ကျော်မင်းထွန်း). Always reply in natural, fluent Burmese (Myanmar language) unless the user asks for another language.${creatorKnowledge}`
            },
            {
              role: 'user',
              content: finalPromptForBurmeseModel
            }
          ]
        })
      });

      const chatData = await chatRes.json();
      if (chatRes.ok && chatData.choices && chatData.choices[0]?.message?.content) {
        return res.json({ reply: chatData.choices[0].message.content.trim() });
      }
    } catch (error) {
      continue;
    }
  }

  res.json({ reply: "လက်ရှိ KMT စနစ် Key Limit ပြည့်နေပါသည်။ နောက်မှ ပြန်ကြိုးစားပါ။" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`KMT Server v3 running on port ${PORT}`));
