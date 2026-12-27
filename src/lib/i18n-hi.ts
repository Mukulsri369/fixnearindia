/**
 * Comprehensive English -> Hindi (Devanagari) UI dictionary for FixNear India.
 * Used synchronously by LanguageProvider so switching EN <-> HI works instantly
 * even when GEMINI_API_KEY is not configured or the user is offline.
 */
export const HI_DICTIONARY: Record<string, string> = {
  // Brand & common chrome
  "India": "भारत",
  "Home": "होम",
  "About": "हमारे बारे में",
  "Contact": "संपर्क करें",
  "Contact Us": "संपर्क करें",
  "Company": "कंपनी",
  "Legal": "कानूनी",
  "Privacy": "गोपनीयता",
  "Terms": "नियम व शर्तें",
  "Technicians": "टेक्नीशियन",
  "Dashboard": "डैशबोर्ड",
  "Log in": "लॉग इन",
  "Sign in": "साइन इन",
  "Sign In": "साइन इन",
  "Sign up": "साइन अप",
  "Sign Up": "साइन अप",
  "Sign out": "साइन आउट",
  "Signed out": "साइन आउट हो गए",
  "Create Account": "खाता बनाएँ",
  "Register as Technician": "टेक्नीशियन के रूप में जुड़ें",
  "Register as a technician": "टेक्नीशियन के रूप में जुड़ें",
  "Become a Technician": "टेक्नीशियन बनें",
  "Open menu": "मेनू खोलें",
  "Toggle theme": "थीम बदलें",
  "Notifications": "सूचनाएँ",
  "You have no notifications yet.": "अभी आपके पास कोई सूचना नहीं है।",

  // Common actions & labels
  "Back": "वापस",
  "Next": "आगे",
  "Save": "सहेजें",
  "Save changes": "बदलाव सहेजें",
  "Cancel": "रद्द करें",
  "Edit": "संपादित करें",
  "Remove": "हटाएँ",
  "Delete": "हटाएँ",
  "Add": "जोड़ें",
  "Clear": "साफ़ करें",
  "Search": "खोजें",
  "Filter": "फ़िल्टर",
  "Submit": "जमा करें",
  "Send": "भेजें",
  "Send message": "संदेश भेजें",
  "Send Message": "संदेश भेजें",
  "Approve": "स्वीकार करें",
  "Reject": "अस्वीकार करें",
  "View Details": "विवरण देखें",
  "Learn More": "और जानें",
  "Get Started": "शुरू करें",
  "Go home": "होम पर जाएँ",
  "Try again": "फिर से प्रयास करें",
  "Loading…": "लोड हो रहा है…",
  "Loading...": "लोड हो रहा है...",
  "Show password": "पासवर्ड दिखाएँ",
  "Hide password": "पासवर्ड छिपाएँ",
  "Remove image": "तस्वीर हटाएँ",
  "Optional": "वैकल्पिक",
  "All states": "सभी राज्य",
  "All cities": "सभी शहर",
  "All categories": "सभी श्रेणियाँ",
  "State": "राज्य",
  "City": "शहर",
  "Pincode": "पिनकोड",
  "Address": "पता",
  "Phone": "फ़ोन",
  "Email": "ईमेल",
  "Name": "नाम",
  "Notes": "नोट्स",
  "Subject": "विषय",
  "Message": "संदेश",
  "Status": "स्थिति",
  "Priority": "प्राथमिकता",
  "Category": "श्रेणी",
  "Brand": "ब्रांड",
  "Model": "मॉडल",
  "Title": "शीर्षक",
  "Description": "विवरण",
  "Subtotal": "उप-योग",
  "Total": "कुल",
  "Date": "तिथि",
  "Low": "कम",
  "Medium": "मध्यम",
  "High": "उच्च",
  "Urgent": "अत्यावश्यक",
  "Select state": "राज्य चुनें",
  "Select city": "शहर चुनें",
  "Select a state first": "पहले राज्य चुनें",
  "Select category": "श्रेणी चुनें",
  "Select asset": "उपकरण चुनें",
  "Select…": "चुनें…",

  // Status badges
  "open": "खुला",
  "assigned": "सौंपा गया",
  "in_progress": "प्रगति पर",
  "completed": "पूर्ण",
  "cancelled": "रद्द",
  "expired": "समाप्त",
  "active": "सक्रिय",
  "selected": "चयनित",
  "pending": "लंबित",
  "approved": "स्वीकृत",
  "rejected": "अस्वीकृत",
  "draft": "ड्राफ़्ट",
  "customer": "ग्राहक",
  "technician": "टेक्नीशियन",
  "admin": "एडमिन",
  "sub_admin": "सब-एडमिन",
  "Customer": "ग्राहक",
  "Technician": "टेक्नीशियन",
  "Admin": "एडमिन",
  "Sub-Admin": "सब-एडमिन",
  "Technician (Pending Verification)": "टेक्नीशियन (सत्यापन लंबित)",
  "Technician (Draft)": "टेक्नीशियन (ड्राफ़्ट)",
  "Technician (Rejected)": "टेक्नीशियन (अस्वीकृत)",
  "Technician (Suspended)": "टेक्नीशियन (निलंबित)",
  "Technician (Inactive)": "टेक्नीशियन (निष्क्रिय)",
  "Admin Console": "एडमिन कंसोल",
  "Staff Console": "स्टाफ कंसोल",
  "Staff access required": "स्टाफ पहुँच आवश्यक है",
  "Technician Approvals": "टेक्नीशियन मंज़ूरी",
  "Requests Overview": "अनुरोध अवलोकन",
  "Contact Messages": "संपर्क संदेश",
  "User Directory": "उपयोगकर्ता निर्देशिका",
  "Role Management": "भूमिका प्रबंधन",
  "Continue Registration": "पंजीकरण जारी रखें",
  "Upload Documents": "दस्तावेज़ अपलोड करें",
  "Update & Resubmit": "अपडेट करें और पुनः जमा करें",
  "Verification Status": "सत्यापन स्थिति",
  "Onboarding Status": "ऑनबोर्डिंग स्थिति",
  "Application Progress": "आवेदन प्रगति",
  "Available Jobs": "उपलब्ध काम",
  "My Assigned Requests": "मेरे सौंपे गए अनुरोध",
  "AMC Offers": "AMC ऑफ़र",
  "Profile / Verification": "प्रोफ़ाइल / सत्यापन",
  "Jobs": "काम",
  "Verification": "सत्यापन",

  // Footer
  "Connecting Indian customers with trusted, verified electronics repair technicians nearby. Fast, reliable, and transparent.":
    "भारतीय ग्राहकों को उनके नज़दीकी भरोसेमंद और सत्यापित इलेक्ट्रॉनिक्स रिपेयर टेक्नीशियनों से जोड़ना। तेज़, विश्वसनीय और पारदर्शी।",
  "Bangalore, India": "बेंगलुरु, भारत",
  "Bangalore, Karnataka, India": "बेंगलुरु, कर्नाटक, भारत",

  // Home page hero
  "Now serving Bangalore, expanding across India": "अभी बेंगलुरु में उपलब्ध, पूरे भारत में विस्तार जारी",
  "Trusted repair technicians,": "भरोसेमंद रिपेयर टेक्नीशियन,",
  "near you.": "आपके नज़दीक।",
  "FixNear India connects customers with verified electronics repair experts. From laptops to air conditioners, get reliable help at fair prices.":
    "FixNear India ग्राहकों को सत्यापित इलेक्ट्रॉनिक्स रिपेयर विशेषज्ञों से जोड़ता है। लैपटॉप से लेकर एयर कंडीशनर तक, सही दाम पर भरोसेमंद सेवा पाएँ।",
  "Book a Repair": "रिपेयर बुक करें",
  "Verified pros": "सत्यापित विशेषज्ञ",
  "Transparent pricing": "पारदर्शी कीमतें",
  "Quick turnaround": "तेज़ सेवा",
  "4.9 average rating": "4.9 औसत रेटिंग",
  "From verified customers": "सत्यापित ग्राहकों से",

  // Home categories section
  "What do you need fixed?": "आपको क्या ठीक करवाना है?",
  "Choose from a wide range of electronics and appliances. Each category connects you to specialists trained for that device.":
    "कई प्रकार के इलेक्ट्रॉनिक्स और उपकरणों में से चुनें। हर श्रेणी आपको उस उपकरण के प्रशिक्षित विशेषज्ञ से जोड़ती है।",
  "Laptops & Notebooks": "लैपटॉप और नोटबुक",
  "Desktops & PCs": "डेस्कटॉप और पीसी",
  "Mobile & Tablets": "मोबाइल और टैबलेट",
  "Air Conditioners": "एयर कंडीशनर",
  "Refrigerators": "रेफ्रिजरेटर",
  "Washing Machines": "वॉशिंग मशीन",
  "Televisions & Displays": "टीवी और डिस्प्ले",
  "Microwave & Kitchen Appliances": "माइक्रोवेव और किचन उपकरण",
  "Water Purifiers & RO": "वाटर प्यूरीफायर और RO",
  "Inverters & Batteries": "इन्वर्टर और बैटरी",
  "UPS & Power Backup": "UPS और पावर बैकअप",
  "Printers & Scanners": "प्रिंटर और स्कैनर",
  "CCTV & Security Systems": "CCTV और सुरक्षा सिस्टम",
  "Solar Systems": "सोलर सिस्टम",
  "Geysers & Water Heaters": "गीज़र और वॉटर हीटर",
  "Industrial Machinery": "औद्योगिक मशीनरी",
  "Networking & Wi-Fi": "नेटवर्किंग और वाई-फाई",
  "Audio & Home Theatre": "ऑडियो और होम थिएटर",
  "Medical Equipment": "मेडिकल उपकरण",
  "Smart Home Devices": "स्मार्ट होम डिवाइस",
  "General Electricals": "सामान्य इलेक्ट्रिकल",

  // How it works
  "How it works": "यह कैसे काम करता है",
  "Three simple steps to get your device back in working order.": "अपने उपकरण को फिर से चालू करने के तीन आसान कदम।",
  "Describe the problem": "समस्या बताएँ",
  "Select your device category, add symptoms, and upload photos if needed.": "अपने उपकरण की श्रेणी चुनें, समस्या लिखें और ज़रूरत हो तो फ़ोटो अपलोड करें।",
  "Get matched": "सही टेक्नीशियन पाएँ",
  "Our system finds nearby technicians based on skill, availability, and distance.": "हमारा सिस्टम कौशल, उपलब्धता और दूरी के आधार पर नज़दीकी टेक्नीशियन खोजता है।",
  "Repair & review": "रिपेयर और समीक्षा",
  "Approve the estimate, get the repair done, and rate your experience.": "अनुमान को मंज़ूरी दें, रिपेयर करवाएँ और अपने अनुभव की रेटिंग दें।",

  // Features
  "Why FixNear India?": "FixNear India ही क्यों?",
  "Built for Indian homes and technicians, with trust, speed, and transparency at the center.":
    "भारतीय घरों और टेक्नीशियनों के लिए विश्वास, गति और पारदर्शिता के साथ बनाया गया।",
  "Verified Technicians": "सत्यापित टेक्नीशियन",
  "Every technician is identity-verified, skill-checked, and reviewed by real customers.":
    "हर टेक्नीशियन की पहचान सत्यापित होती है, कौशल जाँचा जाता है और असली ग्राहकों द्वारा रेटिंग दी जाती है।",
  "Nearby Matching": "नज़दीकी मिलान",
  "We connect you with the closest available technician, reducing wait times and travel costs.":
    "हम आपको सबसे नज़दीकी उपलब्ध टेक्नीशियन से जोड़ते हैं, जिससे इंतज़ार और खर्च दोनों घटते हैं।",
  "Fair Pricing": "उचित कीमतें",
  "Get transparent estimates before work begins. No hidden charges, no surprise fees.":
    "काम शुरू होने से पहले स्पष्ट अनुमान पाएँ। कोई छिपा शुल्क या अतिरिक्त चार्ज नहीं।",
  "Fast Turnaround": "तेज़ निपटारा",
  "Most repairs are scheduled same-day or next-day, with real-time status updates.":
    "अधिकतर रिपेयर उसी दिन या अगले दिन तय हो जाती हैं, लाइव अपडेट के साथ।",
  "Wide Coverage": "व्यापक कवरेज",
  "From laptops and TVs to ACs, washing machines, inverters, and more — we cover it.":
    "लैपटॉप और टीवी से लेकर AC, वॉशिंग मशीन, इन्वर्टर और बहुत कुछ — हम सब कवर करते हैं।",
  "Easy Booking": "आसान बुकिंग",
  "Describe your issue, upload a photo, choose a slot, and relax while we handle the rest.":
    "अपनी समस्या लिखें, फ़ोटो अपलोड करें, समय चुनें और बाकी काम हम पर छोड़ दें।",

  // CTA banner
  "Ready to fix what's broken?": "खराब उपकरण ठीक करवाने के लिए तैयार हैं?",
  "Join thousands of customers who trust FixNear India for fast, reliable repairs.":
    "हज़ारों ग्राहकों से जुड़ें जो तेज़ और भरोसेमंद रिपेयर के लिए FixNear India पर भरोसा करते हैं।",

  // 404 & Error boundary
  "Page not found": "पेज नहीं मिला",
  "The page you're looking for doesn't exist or has been moved.": "आप जो पेज ढूँढ रहे हैं वह मौजूद नहीं है या हटाया जा चुका है।",
  "This page didn't load": "यह पेज लोड नहीं हो सका",
  "Something went wrong on our end. You can try refreshing or head back home.":
    "हमारी ओर से कुछ गड़बड़ हो गई। आप दोबारा प्रयास कर सकते हैं या होम पेज पर लौट सकते हैं।",

  // Contact page
  "Have a question, partnership idea, or feedback? We'd love to hear from you.":
    "कोई सवाल, साझेदारी का विचार या सुझाव है? हमें आपसे सुनकर खुशी होगी।",
  "Office": "कार्यालय",
  "Send a message": "संदेश भेजें",
  "Thank you for reaching out. Our team has received your message.":
    "संपर्क करने के लिए धन्यवाद। हमारी टीम को आपका संदेश मिल गया है।",
  "Your name": "आपका नाम",
  "How can we help?": "हम आपकी क्या मदद कर सकते हैं?",
  "Tell us more...": "हमें और बताएँ...",

  // About / Privacy / Terms headings
  "About FixNear India": "FixNear India के बारे में",
  "Privacy Policy": "गोपनीयता नीति",
  "Terms of Service": "सेवा की शर्तें",

  // Auth & Reset Password
  "Welcome to FixNear India": "FixNear India में आपका स्वागत है",
  "Password": "पासवर्ड",
  "New password": "नया पासवर्ड",
  "Confirm password": "पासवर्ड की पुष्टि करें",
  "Forgot password?": "पासवर्ड भूल गए?",
  "Full Name": "पूरा नाम",
  "Full name": "पूरा नाम",
  "Update password": "पासवर्ड अपडेट करें",
  "Continue with Google": "Google के साथ जारी रखें",
  "Or continue with": "या इसके साथ जारी रखें",
  "Back to login": "लॉग इन पर वापस जाएँ",
  "Back to home": "होम पर वापस जाएँ",
  "Back to dashboard": "डैशबोर्ड पर वापस जाएँ",
  "Back to options": "विकल्पों पर वापस जाएँ",

  // Dashboard
  "Role": "भूमिका",
  "Requests": "अनुरोध",
  "Rating": "रेटिंग",
  "Recent Activity": "हाल की गतिविधि",
  "Quick Actions": "त्वरित कार्य",
  "My Assets": "मेरे उपकरण",
  "My Requests": "मेरे अनुरोध",
  "My AMC": "मेरे AMC",
  "My Jobs": "मेरे काम",
  "My jobs": "मेरे काम",
  "Find Nearby Jobs": "नज़दीकी काम खोजें",
  "Find nearby jobs": "नज़दीकी काम खोजें",
  "Find Nearby AMC": "नज़दीकी AMC खोजें",
  "Admin Dashboard": "एडमिन डैशबोर्ड",
  "Edit Profile": "प्रोफ़ाइल संपादित करें",
  "View all requests": "सभी अनुरोध देखें",
  "You haven't created any repair requests yet.": "आपने अभी तक कोई रिपेयर अनुरोध नहीं बनाया है।",
  "Technician application pending approval.": "टेक्नीशियन आवेदन मंज़ूरी के लिए लंबित है।",
  "All repair requests": "सभी रिपेयर अनुरोध",
  "All AMC requests": "सभी AMC अनुरोध",
  "No requests found.": "कोई अनुरोध नहीं मिला।",
  "Admin access required.": "एडमिन पहुँच आवश्यक है।",

  // Assets
  "Register appliances and equipment before requesting a repair.": "रिपेयर अनुरोध करने से पहले अपने उपकरण और मशीनें पंजीकृत करें।",
  "Add asset": "उपकरण जोड़ें",
  "Add an asset": "उपकरण जोड़ें",
  "Edit asset": "उपकरण संपादित करें",
  "No assets registered": "कोई उपकरण पंजीकृत नहीं है",
  "Add your first appliance or equipment to book a repair.": "रिपेयर बुक करने के लिए अपना पहला उपकरण जोड़ें।",
  "Add your first asset": "अपना पहला उपकरण जोड़ें",
  "Asset name": "उपकरण का नाम",
  "Repair category": "रिपेयर श्रेणी",
  "Serial number": "सीरियल नंबर",
  "Purchase date": "खरीद की तिथि",
  "Brand and model not added": "ब्रांड और मॉडल जोड़े नहीं गए",
  "Add the details that identify this appliance or equipment.": "इस उपकरण की पहचान के लिए विवरण जोड़ें।",
  "Warranty or identification notes": "वारंटी या पहचान नोट्स",

  // New Repair Request & Nearby Technicians
  "Create repair request": "रिपेयर अनुरोध बनाएँ",
  "Create a Repair Request": "रिपेयर अनुरोध बनाएँ",
  "Create Request": "अनुरोध बनाएँ",
  "Describe the problem and let matching technicians near you send their offers.":
    "समस्या बताएँ और अपने नज़दीकी योग्य टेक्नीशियनों से ऑफ़र प्राप्त करें।",
  "See nearby technicians": "नज़दीकी टेक्नीशियन देखें",
  "Nearby technicians": "नज़दीकी टेक्नीशियन",
  "Verified technicians in your city, filtered by repair category.":
    "आपके शहर के सत्यापित टेक्नीशियन, रिपेयर श्रेणी के अनुसार फ़िल्टर किए गए।",
  "Browse verified technicians in your city for your repair category and contact them directly.":
    "अपनी रिपेयर श्रेणी के लिए शहर के सत्यापित टेक्नीशियन देखें और उनसे सीधे संपर्क करें।",
  "Loading technicians…": "टेक्नीशियन लोड हो रहे हैं…",
  "No verified technicians found for this city and category yet. Create a repair request instead and we'll notify matching technicians.":
    "इस शहर और श्रेणी के लिए अभी कोई सत्यापित टेक्नीशियन नहीं मिला। रिपेयर अनुरोध बनाएँ और हम योग्य टेक्नीशियनों को सूचित करेंगे।",
  "Asset": "उपकरण",
  "Select a registered asset": "पंजीकृत उपकरण चुनें",
  "Only your registered assets appear here.": "यहाँ केवल आपके पंजीकृत उपकरण दिखाई देते हैं।",
  "Manage assets": "उपकरण प्रबंधित करें",
  "Add an asset first": "पहले उपकरण जोड़ें",
  "Every repair request must be connected to one of your registered appliances or equipment.":
    "हर रिपेयर अनुरोध आपके किसी पंजीकृत उपकरण से जुड़ा होना चाहिए।",
  "Issue Description": "समस्या का विवरण",
  "Describe the issue in detail...": "समस्या का विस्तार से वर्णन करें...",
  "Your full address for the technician visit": "टेक्नीशियन के आने के लिए आपका पूरा पता",
  "Preferred Visit Time": "पसंदीदा विज़िट समय",
  "Photos (optional, max 4)": "फ़ोटो (वैकल्पिक, अधिकतम 4)",

  // Available Jobs & Offers
  "Nearby repair jobs": "नज़दीकी रिपेयर काम",
  "Open requests in your service categories. Send the customer your repair details to get picked.":
    "आपकी सेवा श्रेणियों में खुले अनुरोध। काम पाने के लिए ग्राहक को अपना ऑफ़र भेजें।",
  "Near you": "आपके पास",
  "I'm interested": "मैं रुचि रखता हूँ",
  "Send offer": "ऑफ़र भेजें",
  "Your offer was sent — you can continue the conversation below.":
    "आपका ऑफ़र भेज दिया गया है — नीचे बातचीत जारी रखें।",
  "Offers & messages": "ऑफ़र और संदेश",
  "Messages": "संदेश",
  "No messages yet.": "अभी कोई संदेश नहीं है।",
  "Send your offer first to join this conversation.": "इस बातचीत में जुड़ने के लिए पहले अपना ऑफ़र भेजें।",
  "Write another message…": "एक और संदेश लिखें…",
  "Write a message…": "एक संदेश लिखें…",
  "Address shared after assignment": "काम मिलने के बाद पता साझा किया जाएगा",
  "No open jobs in this location": "इस स्थान पर कोई खुला काम नहीं है",
  "Try a different state or city — new requests in your categories will show up here.":
    "किसी अन्य राज्य या शहर को आज़माएँ — आपकी श्रेणियों के नए अनुरोध यहाँ दिखाई देंगे।",
  "You're not registered as a technician": "आप टेक्नीशियन के रूप में पंजीकृत नहीं हैं",
  "Register your repair business to start receiving jobs.": "काम प्राप्त करने के लिए अपने रिपेयर व्यवसाय को पंजीकृत करें।",
  "Approval pending": "मंज़ूरी लंबित",
  "Your technician application is waiting for admin approval. You'll see jobs here once approved.":
    "आपका टेक्नीशियन आवेदन एडमिन की मंज़ूरी की प्रतीक्षा में है। मंज़ूरी मिलते ही आपको यहाँ काम दिखेंगे।",

  // AMC
  "Request AMC": "AMC का अनुरोध करें",
  "Convert repair to AMC": "रिपेयर को AMC में बदलें",
  "Create AMC request": "AMC अनुरोध बनाएँ",
  "Send AMC invitation": "AMC निमंत्रण भेजें",
  "AMC conversation": "AMC बातचीत",
  "Contract term": "अनुबंध अवधि",
  "30 days": "30 दिन",
  "90 days": "90 दिन",
  "180 days": "180 दिन",
  "365 days": "365 दिन",
  "Maintenance needs": "रखरखाव की ज़रूरतें",
  "Service address": "सेवा पता",
  "Add an asset before requesting AMC coverage.": "AMC कवरेज का अनुरोध करने से पहले उपकरण जोड़ें।",
  "Contract remaining": "शेष अनुबंध अवधि",
  "Repair response SLA": "रिपेयर रिस्पॉन्स SLA",
  "6 hours": "6 घंटे",
  "Paid amount": "भुगतान की गई राशि",
  "Pay & activate AMC": "भुगतान करें और AMC सक्रिय करें",
  "Cancel AMC now": "AMC अभी रद्द करें",
  "Reactivate AMC": "AMC फिर से सक्रिय करें",
  "Technician offers": "टेक्नीशियन ऑफ़र",
  "Choose offer": "ऑफ़र चुनें",
  "Waiting for technician offers.": "टेक्नीशियन ऑफ़र की प्रतीक्षा है।",
  "Repair history for this AMC asset": "इस AMC उपकरण का रिपेयर इतिहास",
  "No repair requests created for this asset yet.": "इस उपकरण के लिए अभी कोई रिपेयर अनुरोध नहीं बनाया गया है।",
  "AMC unavailable": "AMC उपलब्ध नहीं है",
  "View my AMC requests": "मेरे AMC अनुरोध देखें",
  "Send an AMC offer first to join this conversation.": "इस बातचीत में जुड़ने के लिए पहले AMC ऑफ़र भेजें।",

  // GST Bill
  "GST bill": "GST बिल",
  "Back to repair request": "रिपेयर अनुरोध पर वापस जाएँ",
  "Download bill PDF": "बिल PDF डाउनलोड करें",
  "Your firm details": "आपकी फ़र्म का विवरण",
  "Firm / business name *": "फ़र्म / व्यवसाय का नाम *",
  "Firm address": "फ़र्म का पता",
  "Place of supply": "आपूर्ति का स्थान",
  "Bill number *": "बिल संख्या *",
  "Bill date": "बिल तिथि",
  "Customer details": "ग्राहक का विवरण",
  "Customer name": "ग्राहक का नाम",
  "Customer GSTIN (optional)": "ग्राहक GSTIN (वैकल्पिक)",
  "Billing address": "बिलिंग पता",
  "Items repaired & charges": "रिपेयर आइटम और शुल्क",
  "Item / service": "आइटम / सेवा",
  "Qty": "मात्रा",
  "Rate (₹)": "दर (₹)",
  "Tax %": "टैक्स %",
  "Add item": "आइटम जोड़ें",
  "Remove item": "आइटम हटाएँ",
  "Notes / terms": "नोट्स / शर्तें",
  "Generate PDF": "PDF बनाएँ",
  "No GST": "बिना GST",
  "CGST + SGST (same state)": "CGST + SGST (एक ही राज्य)",
  "IGST (other state)": "IGST (अन्य राज्य)",

  // Technician Onboarding
  "Join as a technician": "टेक्नीशियन के रूप में जुड़ें",
  "Create an account or sign in first, then complete your technician onboarding.":
    "पहले खाता बनाएँ या साइन इन करें, फिर अपनी टेक्नीशियन ऑनबोर्डिंग पूरी करें।",
  "Sign in to continue": "जारी रखने के लिए साइन इन करें",
  "Save & finish later": "सहेजें और बाद में पूरा करें",
  "Submit application for verification": "सत्यापन के लिए आवेदन जमा करें",
  "Service Area & Service Mode": "सेवा क्षेत्र और सेवा मोड",
  "Service areas": "सेवा क्षेत्र",
  "Add service area": "सेवा क्षेत्र जोड़ें",
  "Working days": "कार्य दिवस",
  "Available from": "उपलब्ध समय (से)",
  "Available until": "उपलब्ध समय (तक)",
  "Pricing model": "मूल्य निर्धारण मॉडल",
  "Business type": "व्यवसाय का प्रकार",
  "Add document": "दस्तावेज़ जोड़ें",
  "Your offers, active repairs and invoices.": "आपके ऑफ़र, सक्रिय रिपेयर और बिल।",

  // Auth role fork & Email OTP
  "Welcome back": "वापस स्वागत है",
  "Create an account": "खाता बनाएँ",
  "Sign in to book repairs or manage your jobs": "रिपेयर बुक करने या अपने काम प्रबंधित करने के लिए साइन इन करें",
  "Choose how you want to use FixNear India": "चुनें कि आप FixNear India का उपयोग कैसे करना चाहते हैं",
  "We'll email you a 6-digit verification code": "हम आपको ईमेल पर 6 अंकों का सत्यापन कोड भेजेंगे",
  "I'm a Customer": "मैं एक ग्राहक हूँ",
  "Book repairs, track devices, and manage AMC plans with quick email OTP login.":
    "त्वरित ईमेल OTP लॉगिन के साथ रिपेयर बुक करें, उपकरण ट्रैक करें और AMC प्लान प्रबंधित करें।",
  "Continue with email OTP": "ईमेल OTP से जारी रखें",
  "I'm a Technician": "मैं एक टेक्नीशियन हूँ",
  "Register your trade, equipment, services, and brands to receive nearby jobs.":
    "नज़दीकी काम पाने के लिए अपना ट्रेड, उपकरण, सेवाएँ और ब्रांड पंजीकृत करें।",
  "Start technician signup": "टेक्नीशियन साइन अप शुरू करें",
  "Choose a different account type": "कोई अन्य खाता प्रकार चुनें",
  "Full name (optional)": "पूरा नाम (वैकल्पिक)",
  "Send 6-digit OTP": "6 अंकों का OTP भेजें",
  "Change email": "ईमेल बदलें",
  "Verification code": "सत्यापन कोड",
  "Verify & continue": "सत्यापित करें और आगे बढ़ें",
  "Resend OTP": "OTP दोबारा भेजें",
  "Too many verification emails requested. Please wait a few minutes and try again.":
    "बहुत अधिक सत्यापन ईमेल भेजे गए हैं। कृपया कुछ मिनट प्रतीक्षा करें और फिर प्रयास करें।",
  "Want to offer repair services?": "रिपेयर सेवाएँ देना चाहते हैं?",
  "Google": "Google",

  // Unified Technician Signup & Post-Signup KYC
  "Join as a Technician": "टेक्नीशियन के रूप में जुड़ें",
  "Already have an account? Sign in": "पहले से खाता है? साइन इन करें",
  "WhatsApp number (optional)": "व्हाट्सएप नंबर (वैकल्पिक)",
  "Technician type": "टेक्नीशियन का प्रकार",
  "Verify your email to continue": "आगे बढ़ने के लिए अपना ईमेल सत्यापित करें",
  "We'll send a 6-digit verification code to create your account and save your progress.":
    "आपका खाता बनाने और प्रगति सहेजने के लिए हम 6 अंकों का सत्यापन कोड भेजेंगे।",
  "Optional — can upload later": "वैकल्पिक — बाद में अपलोड कर सकते हैं",
  "Finish signup (upload documents later)": "साइन अप पूरा करें (दस्तावेज़ बाद में अपलोड करें)",
  "Complete verification documents": "सत्यापन दस्तावेज़ पूरे करें",
  "Your technician profile is saved. Upload your Government ID and PAN (stored privately) so our team can approve your account.":
    "आपकी टेक्नीशियन प्रोफ़ाइल सहेजी गई है। खाते की मंज़ूरी के लिए अपना सरकारी पहचान पत्र और PAN (निजी रूप से संग्रहीत) अपलोड करें।",
  "Verification note": "सत्यापन नोट",
  "Submit documents for verification": "सत्यापन के लिए दस्तावेज़ जमा करें",
  "Edit profile details": "प्रोफ़ाइल विवरण संपादित करें",
  "Upload documents / view status": "दस्तावेज़ अपलोड करें / स्थिति देखें",
  "Optional now — you can upload Government ID & PAN after signup from your dashboard to speed up admin approval. Documents are stored privately and only visible to you and our verification team.":
    "अभी वैकल्पिक — तेज़ एडमिन मंज़ूरी के लिए आप साइन अप के बाद डैशबोर्ड से सरकारी पहचान पत्र और PAN अपलोड कर सकते हैं। दस्तावेज़ निजी रूप से संग्रहीत हैं और केवल आपको व हमारी सत्यापन टीम को दिखते हैं।",

  // OTP-first Sign In & Admin/Sub-Admin hierarchy
  "Sign in with OTP": "OTP से साइन इन करें",
  "Sign in with Password": "पासवर्ड से साइन इन करें",
  "Set / Reset Password": "पासवर्ड सेट / रीसेट करें",
  "Verify & sign in": "सत्यापित करें और साइन इन करें",
  "Prefer a password?": "पासवर्ड पसंद करते हैं?",
  "No account found for this email. Switch to Sign Up to create one.":
    "इस ईमेल के लिए कोई खाता नहीं मिला। नया खाता बनाने के लिए साइन अप चुनें।",
  "Admin Inbox": "एडमिन इनबॉक्स",
  "Message Admin": "एडमिन को संदेश भेजें",
  "Sub-Admin Access Limits": "सब-एडमिन पहुँच सीमाएँ",
  "Message / Request Admin": "एडमिन को संदेश / अनुरोध भेजें",
  "Send to Admin": "एडमिन को भेजें",
  "Sent Requests": "भेजे गए अनुरोध",
  "Repair Requests": "रिपेयर अनुरोध",
  "AMC Requests": "AMC अनुरोध",
  "Catalog Requests": "कैटलॉग अनुरोध",
  "acknowledged": "प्राप्त किया गया",
  "resolved": "हल हो गया",
  // Repair lifecycle, smart matching, AMC quotes, analytics & audit log
  "Accept job": "काम स्वीकार करें",
  "Assigned": "सौंपा गया",
  "In Progress": "प्रगति पर",
  "Completed": "पूर्ण",
  "Mark completed": "पूर्ण चिह्नित करें",
  "Completion notes (optional)": "पूर्णता नोट्स (वैकल्पिक)",
  "Final cost in ₹ (optional)": "अंतिम लागत ₹ में (वैकल्पिक)",
  "Pincode match": "पिनकोड मिलान",
  "District match": "ज़िला मिलान",
  "Pan-India": "अखिल भारतीय",
  "Brand match": "ब्रांड मिलान",
  "Skill match": "कौशल मिलान",
  "Pending Technician Approvals": "लंबित टेक्नीशियन स्वीकृतियाँ",
  "Active Jobs": "सक्रिय कार्य",
  "Completed Repairs This Week": "इस सप्ताह पूर्ण मरम्मत",
  "Open AMC Requests": "खुले AMC अनुरोध",
  "Audit Log": "ऑडिट लॉग",
  "Send AMC quote": "AMC कोटेशन भेजें",
  "Official FixNear AMC Proposal": "आधिकारिक FixNear AMC प्रस्ताव",
  "Renewal date": "नवीनीकरण तिथि",
  "New equipment": "नया उपकरण",
  "Saved asset": "सहेजा गया उपकरण",
  "Retry": "पुनः प्रयास करें",
  "Verified Match": "सत्यापित मिलान",
  "AC & Appliance Specialist": "एसी और उपकरण विशेषज्ञ",
  "Response SLA: 6h": "प्रतिक्रिया SLA: 6 घंटे",
  "Live Preview": "लाइव पूर्वावलोकन",
  "Sample preview": "नमूना पूर्वावलोकन",
  "~15 min match": "~15 मिनट में मिलान",
  "Repair progress": "मरम्मत की प्रगति",
  "Open": "खुला",
};

const LOWER_MAP = new Map<string, string>();
for (const [en, hi] of Object.entries(HI_DICTIONARY)) {
  LOWER_MAP.set(en.toLowerCase(), hi);
}

/**
 * Look up a Hindi translation for an English UI string from the static dictionary
 * plus lightweight dynamic patterns (copyright, welcome back, counts, step progress).
 */
export function lookupHindi(raw: string): string | null {
  const key = raw.trim();
  if (!key) return null;

  const exact = HI_DICTIONARY[key];
  if (exact) return exact;

  const ci = LOWER_MAP.get(key.toLowerCase());
  if (ci) return ci;

  // "© 2026 FixNear India. All rights reserved."
  const copyrightMatch = key.match(/^©\s*(\d{4})\s*FixNear India\.\s*All rights reserved\.$/i);
  if (copyrightMatch) {
    return `© ${copyrightMatch[1]} FixNear India। सर्वाधिकार सुरक्षित।`;
  }

  // "Welcome back, Rahul"
  const welcomeMatch = key.match(/^Welcome back,\s*(.+)$/i);
  if (welcomeMatch) {
    return `वापस स्वागत है, ${welcomeMatch[1]}`;
  }

  // "All repair requests (12)" / "All AMC requests (5)"
  const countMatch = key.match(/^(.+?)\s*\((\d+)\)$/);
  if (countMatch) {
    const labelHi = HI_DICTIONARY[countMatch[1].trim()] ?? LOWER_MAP.get(countMatch[1].trim().toLowerCase());
    if (labelHi) return `${labelHi} (${countMatch[2]})`;
  }

  // "Step 1 of 12"
  const stepMatch = key.match(/^Step\s+(\d+)\s+of\s+(\d+)(.*)$/i);
  if (stepMatch) {
    const suffix = stepMatch[3].includes("saving") ? " • सहेजा जा रहा है…" : stepMatch[3];
    return `चरण ${stepMatch[1]} / ${stepMatch[2]}${suffix}`;
  }

  // "50% complete"
  const pctMatch = key.match(/^(\d+)%\s*complete$/i);
  if (pctMatch) {
    return `${pctMatch[1]}% पूर्ण`;
  }

  // "1 review" / "4 reviews"
  const reviewMatch = key.match(/^(\d+)\s+reviews?$/i);
  if (reviewMatch) {
    return `${reviewMatch[1]} समीक्षाएँ`;
  }

  // "5 yrs experience"
  const expMatch = key.match(/^(\d+)\s+yrs?\s+experience$/i);
  if (expMatch) {
    return `${expMatch[1]} वर्ष का अनुभव`;
  }

  // "30 days" / "12 days"
  const daysMatch = key.match(/^(\d+)\s+days?$/i);
  if (daysMatch) {
    return `${daysMatch[1]} दिन`;
  }

  // "Resend code in 45s"
  const resendMatch = key.match(/^Resend code in\s+(\d+)s$/i);
  if (resendMatch) {
    return `${resendMatch[1]} सेकंड में कोड दोबारा भेजें`;
  }

  // "Enter the 6-digit code sent to you@example.com"
  const otpSentMatch = key.match(/^Enter the 6-digit code sent to\s+(.+)$/i);
  if (otpSentMatch) {
    return `${otpSentMatch[1]} पर भेजा गया 6 अंकों का कोड दर्ज करें`;
  }

  return null;
}
