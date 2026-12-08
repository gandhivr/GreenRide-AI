> Parts of this document are out of date; docs/release/HANDOVER.md is the current status.
>
> The .docx and .pdf copies of this document were not regenerated and are older than this file.

# 🚗 GreenRide AI — Easy Website Guide (Beginner Friendly)
**Lok Jagruti Kendra University (LJ University), Ahmedabad**  
*Explained in Simple Words: What It Does, How Every Screen Works, and How the Technology Magic Happens*

---

## 🌟 1. The Big Picture (What is GreenRide AI in Plain English?)

Imagine it is **8:15 AM on a Monday morning in Ahmedabad**:
- You are a student at **LJ University**. You need to reach Sanand Cross Roads by 8:45 AM.
- You open Uber or Ola: The cab fare is **₹250 to ₹350** because of peak morning surge pricing!
- You wait at the bus stop: The AMTS/BRTS bus is overcrowded, late, and drops you far away from the college gate.
- Meanwhile, hundreds of your college classmates are driving their cars or bikes toward LJ University along **SG Highway, Bopal, Prahlad Nagar, and Iskcon** with **3 empty seats** in their cars!

**GreenRide AI connects those two students together!**
- The student driving (**Campus Captain**) shares their empty seats.
- The student needing a ride (**Passenger**) books a seat in **3 clicks** for a fraction of the cost (just ₹30–₹50 fuel contribution).
- The college parking lot has fewer cars, students save 65% of their money, and the environment stays cleaner!

---

## 👥 2. Who Uses This Website? (The 3 Users)

1. **Student Passenger (Commuter):**
   - Needs a ride to or from LJ University.
   - Filters rides by their neighborhood/corridor.
   - Books a seat in under 15 seconds.
   - Receives a secret 6-digit Boarding PIN to show the driver.

2. **Student Driver (Campus Captain):**
   - Drives their personal car or bike to college.
   - Posts their route, departure time, and available seats.
   - Sees a digital list (manifest) of passengers who booked.
   - Types in the passenger's PIN to confirm boarding, offsets fuel costs, and earns Green Points!

3. **GreenRide Admin Staff:**
   - Verification Reviewers check student ID cards and driving licenses.
   - Safety Operators and System Admins can watch active rides.
   - Safety Operators and System Admins get an in-app alert when someone presses the SOS button. They are GreenRide's own staff, not campus security, and this is not a 24/7 service.

---

## 📱 3. Screen-by-Screen Walkthrough (How Every Page Works)

### Screen 1: The Public Landing Page (Home)
- **What it shows:** An overview of the university carpooling mission, total carbon saved across campus, and instant 1-click corridor search buttons.
- **What you do:** If you are new, click **"Sign Up"**. If you already have an account, click **"Login"**.

### Screen 2: Sign-Up & College ID Verification
- **Why college email?** Only students with `@ljku.edu.in` emails can join. This keeps strangers and random commercial drivers off the platform, making it safe for everyone (especially female students).
- **ID Card Check:** You upload a photo of your college ID card. Our AI reader (**Tesseract OCR**) automatically reads your 14-digit enrollment number. If that number is on the official student list (roster) and the name on that record is on the card and matches your account, your ID is marked verified straight away. Otherwise a GreenRide reviewer checks it. The system also works out a match score that only the reviewer sees (it is set to 100 when either the enrolment number or the name matches). The score is advice only and never approves an ID by itself: automatic approval needs a roster match of both the enrolment number and the name (and that roster record must not already belong to another account).

### Screen 3: Student Passenger Dashboard
- **Your Home Base:** Shows your upcoming booked rides, your current **Green Points balance**, and instant search buttons for major Ahmedabad routes (SG Highway, Bopal, Pakwan, Sanand).

### Screen 4: The Famous "3-Click" Ride Booking Flow
*We designed this so anyone can book a ride in under 15 seconds without getting confused!*
- **Click 1:** Tap your corridor preset chip (e.g., *"SG Highway to LJ Campus"*).
- **Click 2:** Browse the matching driver cards. Tap the driver whose time and car you like. A sleek bottom sheet drawer slides up showing driver ratings, car model, and fuel contribution.
- **Click 3:** Tap the big green button: **"Confirm 1 Seat"**. 
  - *Boom!* Your seat is locked. The screen immediately displays your **Secret 6-Digit Boarding PIN** (e.g. `482910`).

### Screen 5: Driver Offering a Ride
- Drivers tap **"Offer a Ride"**.
- They choose their starting point (e.g., Iskcon Cross Roads), departure time (e.g., 8:15 AM), and how many empty seats they have (e.g., 3 seats).
- Tap **"Publish Ride"**, and it instantly appears on all students' screens!

### Screen 6: The In-Cabin Secret PIN Handshake
*Why does this website use a 6-digit PIN?*
- When the car arrives at your pickup point, you hop in and tell the driver: *"Hey, my PIN is 482910!"*
- The driver types `482910` into their cockpit manifest screen.
- The server checks the code:
  - If correct: The passenger is marked **"Boarded"** and the ride begins.
  - If someone tries to guess: It locks after 5 wrong tries.
- **Why this is genius:** The driver cannot start the ride without you, passengers cannot lie and say they took the ride, and zero money/points are wasted!

### Screen 7: Live GPS Map Tracking
- As the car drives along SG Highway, the passenger can watch the car icon glide smoothly along the map in real time!
- It feels like Uber, but built entirely with lightweight, free, open-source maps (**Leaflet.js + OpenStreetMap**).

### Screen 8: The Emergency SOS Button
- If a student ever feels unsafe or an accident happens, there is a big red **Emergency SOS** button.
- **Call 112 first if you are in danger.** GreenRide is not an emergency service and is not staffed 24/7.
- The SOS alerts **GreenRide safety staff** (Safety Operators and System Admins) inside the app, and an alert email goes to the safety inbox if one is set up. It does not go to campus security.
- Your location is included only if you allow it. Staff see the alert on the admin SOS page (there is no alarm sound), acknowledge it, and then resolve it.
- Your SOS screen shows each step only after it really happened: how many staff were alerted, whether the email went out, and when staff acknowledged it.

### Screen 9: Green Points & Carbon Savings
- Every kilometer you carpool saves tailpipe smoke from entering Ahmedabad's air.
- When the driver clicks **"Complete Ride"** at the college gate:
  - The system **estimates** the CO2 saved at 0.100 kg per passenger-km (a modelled estimate, not a measured or certified figure) and fuel saved at 0.08 litres per km. Example: a 12 km trip for one seat shows about 1.2 kg of CO2 and about 1 litre of fuel.
  - Passengers whose boarding code was checked, and their driver, get **Green Points**. Points cannot be redeemed yet.

---

## 💡 4. The "Tech Magic" Explained in Everyday Analogies

| Complex Tech Word | What It Means in Everyday Life |
| :--- | :--- |
| **React 19** | **Like LEGO blocks:** Instead of writing one giant messy web page, we build neat, reusable blocks (Buttons, Map Cards, Dialogs) that snap together effortlessly. |
| **Socket.io (WebSocket)** | **Like a 2-Way Walkie-Talkie:** Traditional websites send a letter and wait for a reply (slow). Socket.io keeps an open walkie-talkie channel, so the server can pass the driver's position to your screen as soon as it arrives (the delay has not been measured). |
| **HMAC-SHA256 hash and AES-256-GCM copy** | **Like a Royal Wax Seal plus a locked drawer:** The server keeps a one-way fingerprint of your PIN made with a secret key (the wax seal) and checks the driver's entry against it. It also keeps a locked, encrypted copy of the PIN (the drawer) so your screen can show the code again if you reopen it. Someone with both the database and the server's secret key could open that drawer. Both are thrown away as soon as you board. |
| **MongoDB `$gte` Atomic Lock** | **Like a Cinema Box Office with 1 Ticket Left:** If two students tap the last seat at the exact same millisecond, MongoDB's atomic lock lets the first one in and tells the second one *"Sorry, seat just taken!"* No double-booking ever. |
| **Leaflet & OpenStreetMap** | **Like a Free Community Road Atlas:** We don't pay thousands of dollars to Google Maps. We use a free, fast, open-source map engine that loads super quick on student mobile phones. |

---

## 🎬 5. How to Demo This Website in 2 Minutes (Presentation Script)

If you are showing this to your college teacher, examiner, or classmates, follow this simple 4-step script:

1. **Step 1 (Open Home):** Open `http://localhost:8080`. Point out the live campus stats and the clean corridor buttons.
2. **Step 2 (The 3-Click Booking):** 
   - Click 1: Tap *"SG Highway to LJ Campus"*.
   - Click 2: Tap the driver card.
   - Click 3: Tap *"Confirm 1 Seat"*. Show the audience: *"Look, in 5 seconds, my seat is reserved and here is my 6-digit Boarding PIN!"*
3. **Step 3 (The Driver Check-In):** Switch to the driver tab, open the manifest, enter the 6-digit PIN, and show how it marks the passenger *"Boarded"*.
4. **Step 4 (Trip Complete):** Tap *"Complete Ride"* at the campus gate. Show the audience the Green Points and Carbon Savings counter go up!
