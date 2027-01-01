import type { IssueCode } from "./issues";

type Copy = readonly [string, string, string];

export const issueLabels = {
  fix: ["Fix first", "पहले ठीक करें", "Pehle fix karo"],
  review: ["Review", "जाँचें", "Check karo"],
  summary: ["Things to check first", "पहले ये बातें जाँचें", "Pehle ye check karo"],
  note: ["Ticking a step records your review. Upload a new ZIP to check your changes.",
    "टिक लगाने से सिर्फ़ आपकी जाँच दर्ज होती है। बदलाव जाँचने के लिए नई ZIP अपलोड करें।",
    "Tick karne se sirf review mark hota hai. Changes check karne ke liye nayi ZIP upload karo."],
  clear: ["No common problems spotted in these checks. Your app still needs testing.",
    "इन जाँचों में कोई आम समस्या नहीं मिली। ऐप को चलाकर जाँचना अभी बाकी है।",
    "In checks mein koi common problem nahi mili. App ko test karna abhi baaki hai."],
} as const satisfies Record<string, Copy>;

export const issueText = {
  manifestMissing: [
    ["Missing package.json","package.json नहीं मिला","Package.json missing hai"],
    ["Review a starter file for the single app entry. Restore the original if available.","एक ऐप के लिए सुझाई फ़ाइल देखें। हो सके तो मूल फ़ाइल रखें।","Suggested file dekho. Original mile toh use restore karo."]],
  dependencyMissing: [
    ["An imported package appears undeclared","पैकेज सूची अधूरी लगती है","Package list adhuri lagti hai"],
    ["Compare imports with package.json and restore the missing dependency from your working project.","इम्पोर्ट और package.json मिलाकर मूल प्रोजेक्ट से पैकेज जोड़ें।","Imports aur package.json match karke original project se package jodo."]],
  importMissing: [
    ["An imported file may be missing","इम्पोर्ट की फ़ाइल शायद गायब है","Imported file missing ho sakti hai"],
    ["Check relative imports and file name capitalization. Restore the original file before publishing.","फ़ाइल का पथ और अक्षर जाँचकर मूल फ़ाइल जोड़ें।","Import path aur spelling check karke original file jodo."]],
  startMissing: [
    ["No start command found", "ऐप शुरू करने की कमांड नहीं मिली", "Start command nahi mili"],
    ["Check whether your app needs a start script in package.json or runs as a static website.",
      "जाँचें कि ऐप के लिए package.json में start कमांड चाहिए या सिर्फ़ वेबसाइट की फ़ाइलें ऑनलाइन रखनी हैं।",
      "Check karo ki package.json mein start script chahiye ya sirf website ki files online rakhni hain."]],
  devStart: [
    ["Start command looks meant for development", "कमांड ऐप बनाते समय इस्तेमाल होने वाली लगती है", "Start command development ke liye lagti hai"],
    ["Check the framework’s guide for the command that starts the live site.",
      "ऑनलाइन ऐप शुरू करने की सही कमांड अपने फ़्रेमवर्क की गाइड में देखें।",
      "Live site start karne ki command apne framework ki guide mein dekho."]],
  startConflict: [
    ["Different startup tools found", "ऐप शुरू करने के अलग-अलग टूल मिले", "Alag startup tools mile"],
    ["Align the tool named in package.json and the lockfiles with the one you use locally.",
      "package.json और लॉक फ़ाइलों में वही टूल रखें जिससे लैपटॉप पर ऐप चलता है।",
      "Package.json aur lockfiles ko laptop par use hone wale tool se match karo."]],
  entryMissing: [
    ["Start file missing from ZIP", "ऐप शुरू करने वाली फ़ाइल ZIP में नहीं है", "Start file ZIP mein nahi mili"],
    ["Check the file path in the start command unless a build step creates that file.",
      "अगर फ़ाइल बिल्ड के समय नहीं बनती तो start कमांड में फ़ाइल का पाथ जाँचें।",
      "Agar build se file nahi banti, toh start command mein file ka path check karo."]],
  buildMissing: [
    ["No build step found", "बिल्ड की कमांड नहीं मिली", "Build step nahi mila"],
    ["The start command appears to need generated files. Check how your app creates them before starting.",
      "ऐप शुरू करने के लिए बनी हुई फ़ाइलें चाहिए लगती हैं। जाँचें कि इन्हें कौन सी कमांड बनाती है।",
      "Start command ko generated files chahiye lagti hain. Check karo ki kaunsi command unhe banati hai."]],
  configMissing: [
    ["A settings file may be missing", "सेटिंग्स की फ़ाइल शायद नहीं है", "Settings file shayad missing hai"],
    ["Check the file named after --config in your start or build command. Keep secrets out of the ZIP.",
      "start या build कमांड में --config के बाद दी गई फ़ाइल जाँचें। ZIP में पासवर्ड न डालें।",
      "Start ya build command mein --config ke baad wali file check karo. ZIP mein secrets mat daalo."]],
  nodeConflict: [
    ["Node.js versions disagree", "Node.js के संस्करण मेल नहीं खाते", "Node.js versions match nahi karte"],
    ["Update these settings to agree with the working version shown by node -v on your laptop.",
      "लैपटॉप पर node -v में दिखने वाले काम कर रहे संस्करण से इन सेटिंग्स का मिलान करें।",
      "Laptop par node -v se milne wale working version ke hisaab se settings match karo."]],
  fixedPort: [
    ["The app uses a fixed port", "ऐप में पोर्ट नंबर तय है", "App ka port fixed hai"],
    ["If your host assigns a port, use process.env.PORT first and keep your local number as a fallback.",
      "अगर होस्ट पोर्ट देता है तो पहले process.env.PORT लें और उसके न मिलने पर अपना नंबर इस्तेमाल करें।",
      "Agar host port deta hai toh pehle process.env.PORT use karo aur local number backup mein rakho."]],
  invalidPort: [
    ["Port unsuitable for a live site", "पोर्ट ऑनलाइन ऐप के लिए सही नहीं है", "Port live app ke liye sahi nahi hai"],
    ["Use the hosting service’s PORT setting instead of a random or out-of-range port.",
      "अनियमित या सीमा से बाहर के पोर्ट की जगह होस्ट की PORT सेटिंग इस्तेमाल करें।",
      "Random ya range se bahar wale port ki jagah host ki PORT setting use karo."]],
  localOnly: [
    ["Server may only accept local connections", "सर्वर शायद सिर्फ़ इसी कंप्यूटर से जुड़ता है", "Server shayad sirf local connections leta hai"],
    ["Check the listening address your host requires for a public web service.",
      "सार्वजनिक वेबसाइट के लिए होस्ट को किस नेटवर्क पते की ज़रूरत है, यह जाँचें।",
      "Public website ke liye host ko kaunsa network address chahiye, check karo."]],
  settingMissing: [
    ["Likely required setting missing from examples", "शायद ज़रूरी सेटिंग उदाहरण में नहीं मिली", "Shayad zaroori setting example mein nahi mili"],
    ["Check this name in your host’s private settings. We can’t see which values are already there.",
      "होस्ट की निजी सेटिंग्स में यह नाम जाँचें। वहाँ के मान हमें नहीं दिखते।",
      "Host ki private settings mein ye naam check karo. Wahan ki values humein nahi dikhti."]],
  publicSecret: [
    ["A private setting may reach visitors", "निजी जानकारी लोगों को दिख सकती है", "Private setting visitors ko dikh sakti hai"],
    ["Keep private values in server-only settings, away from code sent to browsers.",
      "निजी मान सिर्फ़ सर्वर की सेटिंग्स में रखें ताकि वे ब्राउज़र तक न पहुँचें।",
      "Private values sirf server ki settings mein rakho taaki woh browser tak na jaayein."]],
  syntaxError: [
    ["The startup file has invalid JavaScript","स्टार्ट फ़ाइल में JavaScript की गलती है","Start file mein JavaScript error hai"],
    ["Check the file named in the start command for missing brackets or quotes, then upload again.","स्टार्ट कमांड की फ़ाइल में कोष्ठक और उद्धरण जाँचकर फिर अपलोड करें।","Start file ke brackets aur quotes check karke phir upload karo."]],
  scanLimited: [
    ["Part of the server check was skipped", "सर्वर की जाँच अधूरी रही", "Server check adhura raha"],
    ["Check the server’s port manually because some files exceeded the reading limit.",
      "कुछ फ़ाइलें पढ़ने की सीमा से बड़ी थीं। सर्वर का पोर्ट खुद जाँचें।",
      "Kuch files reading limit se badi thi. Server ka port khud check karo."]],
} as const satisfies Record<IssueCode, readonly [Copy, Copy]>;
