# Draft answers for the Embeddathon submission form

**Project name:** Yojana Saathi (योजना साथी)

**Use case:** Many families miss welfare schemes they qualify for because the information is in English or another state's language, full of official terms. A Punjabi-speaking daily-wage worker types "ਮੈਂ ਦਿਹਾੜੀ ਮਜ਼ਦੂਰ ਹਾਂ, ਬੁਢਾਪੇ ਲਈ ਪੈਨਸ਼ਨ ਚਾਹੀਦੀ ਹੈ" (I'm a daily-wage worker and need a pension for old age). Yojana Saathi returns PM Shram Yogi Maan-dhan and Atal Pension Yojana with official links, though both are described only in Hindi and English.

**What it does:** A citizen describes their situation in their own words, in any Indian language, and gets the schemes that fit, even when the scheme is written only in another language. In our test, cross-lingual queries found a correct scheme in the top 3 every time (100%), against 12% for keyword search. Under the hood, one Param 2 Embedding call turns the query into a vector, which is compared with 160 pre-embedded passages for 80 schemes in English and 11 Indian languages. The app shows the best schemes with the matched passage in its original language, eligibility, a confidence label and the official link. "Similar schemes" reuses stored vectors, with no extra model call.

**Who it's for:** Rural and low-income citizens: farmers, workers, women, students and senior citizens. Also the CSC operators, ASHA and anganwadi workers and NGO volunteers who help them. One CSC operator or ASHA worker can search for dozens of families a day, whatever language each family speaks.

**Future plans / vision:** Ingest the full myScheme catalogue and every state portal, one passage per eligibility clause. Add rule-based eligibility questions, an offline Android app for CSC operators and a WhatsApp bot. Add voice input once an approved speech model is allowed, and partner with state helplines.

**Languages tested on:** Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese, English, plus romanised Hindi (Hinglish) and romanised Tamil

**Declaration:** Param 2 Embedding is the only AI model in the product. The README lists every model call.
