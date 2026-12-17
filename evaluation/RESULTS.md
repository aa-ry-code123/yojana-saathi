# Yojana Saathi: retrieval evaluation

Generated 2026-12-17 18:29 by `evaluation/run_eval.ps1`. Index: 80 schemes, 160 passages. Queries: 51 in-scope + 3 out-of-scope.

A query counts as a hit when any of its expected schemes is in the top K. **Cross-lingual** means the query language does not appear in any of the expected scheme's passages, so the match had to cross a language boundary.

| Method | Subset | N | Hit@1 | Hit@3 | Hit@5 | MRR |
|---|---|---|---|---|---|---|
| Param 2 Embedding | All in-scope | 51 | 76% | 100% | 100% | 0.879 |
| Param 2 Embedding | Cross-lingual only | 25 | 72% | 100% | 100% | 0.853 |
| Param 2 Embedding | Same-language | 26 | 81% | 100% | 100% | 0.904 |
| Keyword overlap (no AI) | All in-scope | 51 | 41% | 49% | 57% | 0.488 |
| Keyword overlap (no AI) | Cross-lingual only | 25 | 8% | 12% | 20% | 0.158 |
| Keyword overlap (no AI) | Same-language | 26 | 73% | 85% | 92% | 0.806 |

## Param 2 Embedding by query language

| Query language | N | Hit@1 | Hit@3 | Hit@5 | MRR |
|---|---|---|---|---|---|
| as | 1 | 100% | 100% | 100% | 1.000 |
| bn | 3 | 0% | 100% | 100% | 0.500 |
| en | 7 | 86% | 100% | 100% | 0.929 |
| gu | 2 | 100% | 100% | 100% | 1.000 |
| hi | 16 | 88% | 100% | 100% | 0.938 |
| hi-Latn | 3 | 33% | 100% | 100% | 0.667 |
| kn | 2 | 100% | 100% | 100% | 1.000 |
| ml | 2 | 100% | 100% | 100% | 1.000 |
| mr | 3 | 100% | 100% | 100% | 1.000 |
| or | 2 | 0% | 100% | 100% | 0.500 |
| pa | 2 | 100% | 100% | 100% | 1.000 |
| ta | 4 | 75% | 100% | 100% | 0.833 |
| ta-Latn | 1 | 0% | 100% | 100% | 0.500 |
| te | 3 | 100% | 100% | 100% | 1.000 |

## Confidence calibration (top-1 cosine similarity)

- Correct top-1: 0.692 avg (min 0.531, max 0.805)
- Wrong top-1: 0.680 avg (min 0.571, max 0.802)
- Out-of-scope queries: 0.383 avg (min 0.352, max 0.422)

## Per-query results (Param 2 Embedding)

| Query | Lang | Expected | Rank | Top-1 (sim, passage lang) | Keyword rank |
|---|---|---|---|---|---|
| मेरे पास 2 एकड़ खेत है, खेती के खर्च के लिए सरकार से हर साल पैसा मिलता है क्या? | hi | pm-kisan,pm-kisan-maandhan | 2 | krishak-bandhu (0.642, bn) | 1 |
| बारिश से मेरी फसल बर्बाद हो गई, नुकसान की भरपाई कैसे होगी? | hi | pmfby | 1 | pmfby (0.623, hi) | 1 |
| किसान को कम ब्याज पर खेती के लिए कर्ज चाहिए | hi ↔ | kisan-credit-card | 1 | kisan-credit-card (0.771, pa) | 25 |
| गरीब परिवार को अस्पताल में 5 लाख तक मुफ्त इलाज | hi | ab-pmjay,ayushman-vay-vandana,rajasthan-maa-yojana | 2 | kerala-kasp (0.802, ml) | 1 |
| गांव में पक्का घर बनाने के लिए सरकारी पैसा | hi | pmay-g | 1 | pmay-g (0.712, hi) | 1 |
| मुफ्त गैस कनेक्शन गरीब महिलाओं के लिए | hi ↔ | ujjwala | 1 | ujjwala (0.774, bn) | 34 |
| गांव में साल में 100 दिन मजदूरी का काम चाहिए | hi | mgnrega | 1 | mgnrega (0.672, hi) | 1 |
| बेटी की पढ़ाई और शादी के लिए बचत खाता | hi ↔ | sukanya-samriddhi | 1 | sukanya-samriddhi (0.733, ta) | 43 |
| मैं रेहड़ी पटरी पर सामान बेचता हूं, छोटा लोन चाहिए | hi ↔ | pm-svanidhi | 1 | pm-svanidhi (0.649, en) | 33 |
| सस्ती जेनेरिक दवाइयां कहां मिलेंगी | hi ↔ | jan-aushadhi | 1 | jan-aushadhi (0.738, ta) | 10 |
| असंगठित मजदूर हूं, 60 साल के बाद पेंशन चाहिए | hi | pm-sym,atal-pension-yojana | 1 | atal-pension-yojana (0.664, hi) | 1 |
| गर्भवती महिला को पहले बच्चे पर पैसे की मदद | hi | pmmvy,janani-suraksha-yojana | 1 | pmmvy (0.697, hi) | 1 |
| छत पर सोलर पैनल लगाकर बिजली बिल कम करना | hi | pm-surya-ghar | 1 | pm-surya-ghar (0.722, hi) | 1 |
| मुफ्त राशन गेहूं चावल हर महीने | hi | pmgkay,one-nation-one-ration-card | 1 | pmgkay (0.696, hi) | 1 |
| en amma ku 70 vayasu aagudhu pension venum | ta-Latn ↔ | nsap-old-age-pension,nsap-widow-pension,nsap-disability-pension,national-family-benefit-scheme | 2 | ayushman-vay-vandana (0.62, hi) | 4 |
| என் அம்மாவுக்கு 70 வயது, மாதம் முதியோர் ஓய்வூதியம் கிடைக்குமா? | ta ↔ | nsap-old-age-pension,nsap-widow-pension,nsap-disability-pension,national-family-benefit-scheme | 3 | madhu-babu-pension (0.629, en) | 29 |
| குடும்பத் தலைவிக்கு மாதம் ஆயிரம் ரூபாய் உதவித்தொகை | ta | kalaignar-magalir-urimai-thogai | 1 | kalaignar-magalir-urimai-thogai (0.736, ta) | 1 |
| விவசாயிக்கு பயிர் காப்பீடு வேண்டும், மழையில் பயிர் நாசம் | ta ↔ | pmfby | 1 | pmfby (0.722, hi) | 3 |
| கர்ப்பிணி பெண்ணுக்கு மருத்துவமனை பிரசவ செலவுக்கு உதவி | ta ↔ | janani-suraksha-yojana,pmmvy | 1 | janani-suraksha-yojana (0.678, or) | 8 |
| আমার মেয়ের পড়াশোনার খরচ চালাতে পারছি না, বিয়ে দিতে চাই না | bn | kanyashree,beti-bachao-beti-padhao,sukanya-samriddhi | 2 | nijut-moina (0.571, as) | 4 |
| গৃহিণী মহিলাদের প্রতি মাসে টাকা দেয় এমন প্রকল্প | bn | lakshmir-bhandar,kalaignar-magalir-urimai-thogai,ladki-bahin,orunodoi | 2 | gruha-lakshmi (0.766, kn) | 1 |
| গরিব পরিবারের জন্য বিনামূল্যে হাসপাতালে চিকিৎসা | bn ↔ | ab-pmjay,ayushman-vay-vandana,rajasthan-maa-yojana | 2 | kerala-kasp (0.733, ml) | 10 |
| घर बांधायला पैसे नाहीत, सरकारी मदत मिळेल का? | mr | pmay-g,pmay-u | 1 | pmay-g (0.673, hi) | 3 |
| महिलांना दर महिन्याला पैसे मिळणारी योजना | mr | ladki-bahin,lakshmir-bhandar,kalaignar-magalir-urimai-thogai,orunodoi | 1 | kalaignar-magalir-urimai-thogai (0.755, ta) | 22 |
| शेतकऱ्याला सोलर पंप बसवण्यासाठी अनुदान | mr ↔ | pm-kusum | 1 | pm-kusum (0.805, gu) | 6 |
| నేను వీధిలో కూరగాయలు అమ్ముతాను, చిన్న రుణం కావాలి | te ↔ | pm-svanidhi,mudra | 1 | pm-svanidhi (0.603, en) | 18 |
| రైతుకు ఎకరానికి పెట్టుబడి సాయం | te | rythu-bharosa,pm-kisan,pm-kisan-maandhan | 1 | rythu-bharosa (0.731, te) | 1 |
| నిరుద్యోగ యువతకు నైపుణ్య శిక్షణ | te | pmkvy | 1 | pmkvy (0.77, te) | 1 |
| મારા પિતાનું ઓપરેશન છે, હોસ્પિટલનો ખર્ચ બહુ વધારે છે | gu ↔ | ab-pmjay,ayushman-vay-vandana,rajasthan-maa-yojana | 1 | ab-pmjay (0.581, hi) | 12 |
| નાનો ધંધો શરૂ કરવા માટે લોન જોઈએ | gu ↔ | mudra,pmegp,stand-up-india | 1 | stand-up-india (0.685, pa) | 21 |
| ഞാൻ മീൻപിടുത്തക്കാരനാണ്, ബോട്ടിനും വലയ്ക്കും സഹായം വേണം | ml | pm-matsya-sampada | 1 | pm-matsya-sampada (0.531, en) | 2 |
| വയസ്സായവർക്ക് കണ്ണട, ശ്രവണ സഹായി പോലുള്ള ഉപകരണങ്ങൾ | ml ↔ | rashtriya-vayoshri-yojana,adip | 1 | rashtriya-vayoshri-yojana (0.747, mr) | 38 |
| ਮੈਂ ਦਿਹਾੜੀ ਮਜ਼ਦੂਰ ਹਾਂ, ਬੁਢਾਪੇ ਲਈ ਪੈਨਸ਼ਨ ਚਾਹੀਦੀ ਹੈ | pa ↔ | pm-sym,atal-pension-yojana,nsap-old-age-pension,nsap-widow-pension,nsap-disability-pension,national-family-benefit-scheme | 1 | pm-sym (0.654, hi) | 26 |
| ਬੈਂਕ ਖਾਤਾ ਨਹੀਂ ਹੈ, ਜ਼ੀਰੋ ਬੈਲੈਂਸ ਖਾਤਾ ਖੋਲ੍ਹਣਾ ਹੈ | pa ↔ | jan-dhan | 1 | jan-dhan (0.679, en) | 33 |
| ಅಂಗವಿಕಲ ವ್ಯಕ್ತಿಗೆ ಗಾಲಿಕುರ್ಚಿ ಮತ್ತು ಸಾಧನಗಳು ಬೇಕು | kn ↔ | adip,udid-card,nsap-disability-pension | 1 | adip (0.686, hi) | 30 |
| ಕಟ್ಟಡ ಕಾರ್ಮಿಕರಿಗೆ ಸರ್ಕಾರದ ಸೌಲಭ್ಯಗಳು | kn ↔ | bocw-welfare,e-shram | 1 | bocw-welfare (0.781, pa) | 49 |
| ଚାଷୀ ପରିବାରକୁ ଚାଷ ପାଇଁ ଟଙ୍କା ସହାୟତା | or ↔ | pm-kisan,pm-kisan-maandhan,rythu-bharosa | 2 | krishak-bandhu (0.734, bn) | 5 |
| ମାଗଣା ସ୍ୱାସ୍ଥ୍ୟ ଚିକିତ୍ସା ଗରିବ ପରିବାର ପାଇଁ | or ↔ | ab-pmjay,ayushman-vay-vandana,rajasthan-maa-yojana | 2 | kerala-kasp (0.755, ml) | 12 |
| দুখীয়া পৰিয়ালৰ মহিলাক প্ৰতি মাহে টকা | as | orunodoi,lakshmir-bhandar,kalaignar-magalir-urimai-thogai,ladki-bahin | 1 | kalaignar-magalir-urimai-thogai (0.719, ta) | 1 |
| I am pregnant and need help with hospital delivery costs | en | janani-suraksha-yojana,pmmvy | 1 | janani-suraksha-yojana (0.582, en) | 4 |
| I lost my husband, is there any pension for widows? | en | nsap-widow-pension,nsap-old-age-pension,nsap-disability-pension,national-family-benefit-scheme | 1 | nsap-widow-pension (0.645, bn) | 13 |
| scholarship for SC student after class 10 | en | national-scholarship-portal,pm-usp,post-matric-scholarship-sc | 1 | post-matric-scholarship-sc (0.759, en) | 1 |
| I am a carpenter, I want tools and training from government | en | pm-vishwakarma | 2 | pmkvy (0.609, te) | 2 |
| accident insurance for just 20 rupees a year | en | pmsby | 1 | pmsby (0.725, te) | 1 |
| life insurance cover cheap premium bank account | en | pmjjby | 1 | pmjjby (0.702, gu) | 1 |
| woman facing violence at home needs shelter and legal help | en | one-stop-centre,mission-shakti | 1 | one-stop-centre (0.696, en) | 1 |
| gas cylinder free mein milega kya gareeb parivar ko | hi-Latn ↔ | ujjwala | 1 | ujjwala (0.587, bn) | 1 |
| ghar banane ke liye paisa chahiye gaon mein | hi-Latn ↔ | pmay-g,pmay-u | 2 | mgnrega (0.61, hi) | 13 |
| bacchon ko school mein dopahar ka khana | hi-Latn ↔ | pm-poshan,saksham-anganwadi-poshan | 2 | tn-cm-breakfast-scheme (0.685, ta) | 1 |
| मुझे गांव में शौचालय बनवाना है | hi ↔ | swachh-bharat-toilet | 1 | swachh-bharat-toilet (0.655, bn) | 51 |
| मजदूर कार्ड बनवाना है असंगठित क्षेत्र | hi | e-shram | 1 | e-shram (0.665, hi) | 1 |
| what is the cricket score today | en |  | OOS | kisan-credit-card (0.375, pa) |  |
| मुझे पिज़्ज़ा ऑर्डर करना है | hi |  | OOS | pm-poshan (0.422, kn) |  |
| இன்று வானிலை எப்படி இருக்கும்? | ta |  | OOS | enam (0.352, mr) |  |
