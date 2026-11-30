# Arabic translation rules: ATEÏS Middle East website

**Audience:** consultants, contractors, facility managers and developers in the UAE and the Gulf, plus homeowners (VELOX villa systems).

**Language and tone:** Modern Standard Arabic, professional, clear and concise. Use marketing-site tone, not legal tone.

## Hard rules
1. **Translate faithfully.** Never add facts, claims, numbers, guarantees, certifications, 24/7, prices, or anything not in the English. Never drop information.
2. **Keep in English, exactly as written.** Never translate these, never transliterate them into Arabic letters, and never write them twice:
   - **Names:**
     - the company name and legal name: "ATEÏS", "ATEÏS Middle East", "ATEÏS Middle East FZCO" (with the Ï);
     - the team name "POSSIBLE TEAM", and "ForgeWeb";
     - people's names: Hussam Al Haddad, Philip (Phil) Witts, Pranav Bhavsar, Ajay Yadav.
   - **Brands, products and models:** VELOX, VELOX CLOUD, BOUTIQUE, IDA8 / IDA8C / IDA8SL, DIVA, PRIMA VA, TERRACOM, Messenger Pro, PENTON, MAGELLAN, VANTUM, DENALI, VERS, Bakhoor Mode, PRO-STREAM, UAP G3, TuneXu, Xchange-300, TECNARE, ASHLY, SoundTube, SeaWorld, WhatsApp, LinkedIn, Dante, Modbus, EASE.
   - **Standards and bodies:** EN 54 / EN 54-16 / EN 54-24, BS 5839, NFPA 72, UL / cULus, ISO 9001, BSI, LPCB, Intertek, VdS.
   - **Tech terms and acronyms used as-is:** PA/VA, IP, IoT (when written as an acronym), DSP, BMS, SIP/VoIP, TCP/IP, RS232/RS485, PIDS, STI, AM/FM, PoE, line array.
     - Write the English term **once**, with **no "Arabic (English)" doubles**, unless the English has the parenthesis itself (e.g. "Public Address & Voice Alarm (PA/VA)" → "النداء العام والإنذار الصوتي (PA/VA)").
     - When the English spells the idea out ("Public Address & Voice Alarm", "Internet of Things"), translate it normally.
   - **Codes and units:** LIU-1, P.O. Box numbers, zone counts, mA, W, dB.
   - **Contact details:** emails, URLs and phone numbers.
   - **Forbidden transliterations:** أتيس, فيلوكس, بوتيك, ديفا, بريما, تيراكوم, ميسنجر, بنتون, ماجلان, واتساب, لينكد إن, إيميل, سيليكون أويسس, فورج ويب.
2b. **Always translate into Arabic** (this is the necessary text):
   - headings, body text, buttons, labels, form fields and options, placeholders and validation messages;
   - FAQ, footer, chat UI and built-in chat answers;
   - alt, aria-label and title text;
   - generic words: loudspeakers, fire alarm, detectors, head office, factory, distributors;
   - city, area and landmark names that have an established Arabic name: دبي، واحة دبي للسيليكون، أبوظبي، الإمارات، برج العرب، مترو دبي، مول الإمارات، أبراج جميرا الإمارات، مطار الملك خالد الدولي.
3. **Digits:** use Western digits (0-9), as used in the UAE: "منذ 2006"، "+2,500 مشروع".
4. **Markup:** keep any HTML tags in a string exactly (`<b>…</b>`, `<br>`), plus `\n` line breaks and `•` bullets. Translate the text inside `<b>`.
5. **Sentence fragments:** some English strings are fragments of one heading split by an inline element (a heading whose last words are an `<em>` accent, e.g. "Leading innovation in" + "life safety.").
   - Open the page source and look at the surrounding markup, so the Arabic reads naturally in the same order.
   - Each fragment must stay a separate entry.
   - Keep end punctuation where the English has it. Use the Arabic comma "،" inside sentences.
6. **Short UI labels stay short:** buttons, chips, nav and tabs. Example: "Request a quote" → "اطلب عرض سعر".
7. **Chat chips:** a chip's Arabic label must contain the Arabic keywords of the chat intent it opens (see the `KB` regexes in `index.html`), e.g. "Villa fire alarms" → "إنذار الحريق للفلل" (matches فلل).
8. **Brand-only strings:** if a string is only a brand or model name (e.g. "ATEÏS"), its translation is the same text unchanged.
9. **Dashes:** keep "—" dashes and "·" separators where they help.

## Glossary (use these exact terms)
| English | Arabic |
|---|---|
| Public Address & Voice Alarm | النداء العام والإنذار الصوتي |
| PA/VA systems | أنظمة PA/VA |
| voice alarm / voice evacuation | الإنذار الصوتي / الإخلاء الصوتي |
| background music | الموسيقى الخلفية |
| paging | النداء |
| commercial & pro audio | الصوتيات التجارية والاحترافية |
| loudspeakers | مكبرات الصوت |
| fire detection & alarm | كشف الحريق والإنذار |
| fire alarm | إنذار الحريق |
| detectors | الكواشف |
| smart city & IoT | المدن الذكية وإنترنت الأشياء |
| life safety | أنظمة السلامة |
| certified (to EN 54-16) | معتمدة وفق EN 54-16 |
| Civil Defence | الدفاع المدني |
| distributors | الموزعون |
| head office & factory | المكتب الرئيسي والمصنع |
| Dubai Silicon Oasis | واحة دبي للسيليكون |
| solutions | الحلول |
| projects / reference projects | المشاريع / مشاريع مرجعية |
| industries | القطاعات |
| quote / quotation | عرض سعر |
| Request a quote | اطلب عرض سعر |
| Talk to a human | تحدث مع موظف |
| Call | اتصل |
| Email | البريد الإلكتروني |
| P.O. Box | ص.ب. |
| since 2006 | منذ 2006 |
| assistant (the chatbot) | المساعد |
| Leading Innovation in Life-Safety Industry | رواد الابتكار في قطاع أنظمة السلامة |
| Leading With Vision | ريادة برؤية |

## Output format
Write a JSON object `{ "<English exactly as given>": "<Arabic>" }` with every `en` value from your todo file as a key, character for character, with no key left out. Save it as UTF-8, then check that it parses with `node -e "JSON.parse(require('fs').readFileSync(FILE,'utf8'))"`, and confirm the key count matches the todo file.
