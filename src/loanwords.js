// English words that are common in Indian speech, as the Hindi recogniser
// spells them. Used to show "meeting" instead of "मीटिंग".
// DRAFT: written without review by a Hindi language expert.
//
// Left out on purpose: spellings that are also everyday Hindi words, such as
// मेल (match / mail), बस (enough / bus) and पास (near / pass).

const TABLE = `
अकाउंट account
अटेंडेंस attendance
अपडेट update
अपलोड upload
अपॉइंटमेंट appointment
असाइनमेंट assignment
आइडिया idea
आईडी ID
इंजीनियर engineer
इंटरनेट internet
इंटरव्यू interview
इंपोर्टेंट important
इंस्टॉल install
ईमेल email
एक्सपोर्ट export
एक्सप्लेन explain
एग्जाम exam
एग्जांपल example
एड्रेस address
एप्लीकेशन application
एरर error
ऐप app
ऑनलाइन online
ऑप्शन option
ऑफलाइन offline
ऑफिस office
ऑर्डर order
ऑटो auto
ओके OK
कंट्रोल control
कंप्यूटर computer
कंपनी company
कनेक्ट connect
कन्फर्म confirm
कमांड command
कमांड्स commands
कस्टमर customer
कार्ड card
कॉपी copy
कॉल call
कॉलेज college
कीबोर्ड keyboard
कैंसिल cancel
कैमरा camera
कोर्स course
क्लाइंट client
क्लास class
क्लिक click
क्वेश्चन question
गुड good
ग्राफ graph
ग्रुप group
चार्जर charger
चार्ट chart
चेक check
चैप्टर chapter
जीमेल Gmail
जॉब job
टाइप type
टाइम time
टारगेट target
टिकट ticket
टीचर teacher
टीम team
टेक्स्ट text
टेबल table
टेस्ट test
टैब tab
टॉपिक topic
ट्यूटोरियल tutorial
ट्रेन train
ट्रेनिंग training
डाउनलोड download
डाटा data
डाटाबेस database
डायग्राम diagram
डायलॉग dialog
डिग्री degree
डिजाइन design
डिलीट delete
डिस्कस discuss
डिस्प्ले display
डेटा data
डेडलाइन deadline
डेमो demo
डेली daily
डेस्कटॉप desktop
डॉक्टर doctor
डॉक्यूमेंट document
डिफॉल्ट default
ड्रैग drag
नंबर number
नेटवर्क network
नोट note
नोट्स notes
नोटिस notice
पार्टी party
पासवर्ड password
पेज page
पेमेंट payment
पॉइंट point
पोस्ट post
प्रिंट print
प्रेजेंटेशन presentation
प्रैक्टिकल practical
प्रॉब्लम problem
प्रोग्राम program
प्रोजेक्ट project
प्रोफेसर professor
प्लान plan
प्लीज please
प्लेटफॉर्म platform
फंक्शन function
फाइल file
फाइनल final
फिल्टर filter
फीडबैक feedback
फीस fees
फॉर्म form
फोटो photo
फोन phone
फोल्डर folder
बजट budget
बटन button
बुक book
बैंक bank
बैटरी battery
बॉक्स box
बॉस boss
ब्राउजर browser
मशीन machine
माइक mic
माउस mouse
मार्क्स marks
मार्केट market
मीटिंग meeting
मेन्यू menu
मेसेज message
मैनेजर manager
मैसेज message
मॉडल model
मॉनिटर monitor
मॉर्निंग morning
मोबाइल mobile
यूजर user
यूनिवर्सिटी university
यूनिट unit
रिकॉर्ड record
रिजल्ट result
रिपोर्ट report
रिव्यू review
रीडिंग reading
रूम room
रेडी ready
लाइन line
लाइब्रेरी library
लिंक link
लिस्ट list
लेक्चर lecture
लेवल level
लैपटॉप laptop
लैब lab
लॉगिन login
लॉन्च launch
वर्जन version
विंडो window
वीडियो video
वेबसाइट website
शेयर share
सब्जेक्ट subject
सर्च search
सर्वर server
सर्विस service
साइज size
साइंस science
सिग्नल signal
सिलेक्ट select
सिस्टम system
सेंटर center
सेंड send
सेक्शन section
सेटअप setup
सेटिंग setting
सेटिंग्स settings
सेमेस्टर semester
सेव save
सॉफ्टवेयर software
सॉरी sorry
स्कूल school
स्क्रीन screen
स्टार्ट start
स्टूडेंट student
स्टूडेंट्स students
स्टेप step
स्टेशन station
स्पीड speed
स्पोकन spoken
स्लाइड slide
हेल्प help
हॉस्पिटल hospital
होमवर्क homework
`;

// Folds spelling differences that do not change the word: nukta, long and
// short i/u, ॉ and ो, and the different ways of writing a nasal.
export function foldKey(word) {
  return word
    .normalize('NFD')
    .replace(/[\u093C\u200C\u200D]/g, '')
    .replace(/\u0949/g, '\u094B').replace(/\u0911/g, '\u0913')
    .replace(/\u0940/g, '\u093F').replace(/\u0942/g, '\u0941')
    .replace(/\u0908/g, '\u0907').replace(/\u090A/g, '\u0909')
    .replace(/\u0901/g, '\u0902')
    .replace(/[ङञणनम]\u094D(?=[क-ह])/g, '\u0902')
    .toLowerCase();
}

const LOANWORDS = new Map(
  TABLE.trim().split('\n').map((row) => {
    const at = row.indexOf(' ');
    return [foldKey(row.slice(0, at)), row.slice(at + 1)];
  }),
);

export function toEnglish(word) {
  return LOANWORDS.get(foldKey(word)) ?? null;
}
