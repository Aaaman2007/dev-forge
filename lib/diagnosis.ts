// Treat all text as untrusted. Return only fixed categories, never matching text.
const patterns = [
  ["start", /missing script:\s*["']?start\b|command ["']start["'] not found/i],
  ["build", /missing script:\s*["']?build\b|command ["']build["'] not found/i],
  ["folder", /could not read package\.json|enoent[^\n]{0,300}package\.json|no package\.json found/i],
  ["version", /\bebadengine\b|unsupported node(?:\.js)? version|engine ["']node["'] is incompatible|requires node\.js version/i],
  ["lock", /npm ci[^\n]{0,180}(?:in sync|existing package-lock)|err_pnpm_outdated_lockfile/i],
  ["module", /modulenotfounderror:|no module named|cannot find (?:module|package)|\b(?:err_)?module_not_found\b|module not found:|failed to resolve import/i],
  ["port", /no open ports detected|port scan timeout|no open http ports|eaddrinuse|address already in use/i],
  ["settings", /(?:missing|required|undefined|not found)[^\n]{0,60}(?:environment variable|env var)|(?:environment variable|env var)[^\n]{0,100}(?:missing|required|undefined|not found|not set)/i],
  ["database", /sqlite3\.operationalerror|unable to open database file|readonly database|password authentication failed for user|mongoserverselectionerror|can['’]t reach database server|prisma[^\n]{0,100}p100[01]|database connection failed/i],
  ["memory", /heap out of memory|oomkilled|out of memory|exceeded memory limit/i],
  ["syntax", /syntaxerror:|error ts\d{4}:|failed to compile/i],
] as const;

export type Cause = typeof patterns[number][0] | "unknown" | "unavailable" | "stopped" | "large";
export function diagnose(text:string):Cause {
  if (text.length>256_000) return "large";
  const clean=text.replace(/\x1b\[[0-9;]*m/g,"");
  return patterns.find(([,pattern])=>pattern.test(clean))?.[0] ?? "unknown";
}

export const remedies = {
  start:["The app may lack a start command. Check the start script in package.json.","ऐप शुरू करने की कमांड शायद नहीं है। package.json में start जाँचें।","Start command missing ho sakti hai. Package.json mein start check karo."],
  build:["The build command may be missing. Match Render’s build command to the scripts in package.json.","बिल्ड कमांड शायद नहीं है। Render की बिल्ड कमांड को package.json के scripts से मिलाएँ।","Build command missing ho sakti hai. Render ki build command package.json ke scripts se match karo."],
  folder:["Render may be looking in the wrong folder. Set Root Directory to the folder containing package.json.","Render शायद गलत फ़ोल्डर देख रहा है। Root Directory में package.json वाला फ़ोल्डर चुनें।","Render shayad galat folder dekh raha hai. Root Directory mein package.json wala folder chuno."],
  version:["Node.js may be incompatible. Compare the version required by the app with the version selected on Render.","Node.js का संस्करण अलग हो सकता है। ऐप की ज़रूरत और Render का संस्करण मिलाएँ।","Node.js version match nahi ho raha hoga. App aur Render ki versions compare karo."],
  lock:["The saved package list may be out of date. Regenerate the lockfile in your trusted local project and commit it with package.json.","पैकेज सूची पुरानी हो सकती है। अपने भरोसेमंद प्रोजेक्ट में लॉक फ़ाइल फिर बनाकर package.json के साथ GitHub पर डालें।","Package list purani ho sakti hai. Trusted project mein lockfile dobara bana kar package.json ke saath commit karo."],
  module:["A package or file may be missing. Check the missing name in Render against the dependency list and file names.","पैकेज या फ़ाइल शायद नहीं मिली। Render में पहला गायब नाम निर्भरता सूची और GitHub की फ़ाइलों से मिलाएँ।","Package ya file missing ho sakti hai. Render ka pehla missing naam dependency list aur GitHub filenames se match karo."],
  port:["The app may not be reachable. Check that it listens on 0.0.0.0 using PORT.","ऐप तक पहुँचना मुश्किल हो सकता है। जाँचें कि सर्वर 0.0.0.0 पर PORT इस्तेमाल करता है।","App reachable nahi lagti. Check karo ki server 0.0.0.0 par PORT use kare."],
  settings:["A private setting may be missing. Add the required value in Render’s Environment tab and keep it out of GitHub and chat.","निजी सेटिंग गायब हो सकती है। मान सिर्फ़ Render के Environment में डालें, GitHub या चैट में नहीं।","Private setting missing ho sakti hai. Value sirf Render ke Environment mein daalo, GitHub ya chat mein nahi."],
  database:["The app may be unable to reach its database. Verify the connection details privately in Render’s Environment tab.","डेटाबेस से जुड़ने में समस्या हो सकती है। Render के Environment में कनेक्शन की जानकारी निजी तौर पर जाँचें।","Database connection mein problem lagti hai. Render ke Environment mein details privately check karo."],
  memory:["The app may have run out of memory. Check the memory graph on Render around the failure time.","मेमोरी कम पड़ सकती है। Render में उस समय का मेमोरी ग्राफ़ देखें।","Memory kam padi hogi. Render par failure ke time ka memory graph dekho."],
  syntax:["The code may not compile. Open the first file and line flagged by the build in your editor.","कोड शायद बिल्ड नहीं हुआ। पहली बताई गई फ़ाइल और लाइन अपने एडिटर में खोलें।","Code compile nahi hua hoga. Build mein batayi pehli file aur line editor mein kholo."],
  unknown:["I couldn’t identify a cause. Find the first error above the final failure message in Render.","कारण स्पष्ट नहीं है। Render में आखिरी संदेश के ऊपर पहली त्रुटि खोजें।","Cause clear nahi hai. Render mein last message se pehle wali first error dekho."],
  unavailable:["I couldn’t read the logs. Try a short error excerpt below.","लॉग नहीं मिले। नीचे त्रुटि का छोटा हिस्सा आज़माएँ।","Logs nahi mile. Neeche error ka chhota hissa try karo."],
  stopped:["This deployment stopped. Check its status in Render before retrying.","प्रकाशन रुक गया। फिर कोशिश से पहले Render में स्थिति देखें।","Deployment ruk gaya. Retry se pehle Render par status dekho."],
  large:["Copy a shorter excerpt around the first error.","पहली त्रुटि के पास का छोटा हिस्सा कॉपी करें।","First error ke paas ka chhota part copy karo."],
} as const satisfies Record<Cause,readonly [string,string,string]>;
