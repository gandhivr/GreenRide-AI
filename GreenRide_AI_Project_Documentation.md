> Parts of this document are out of date; docs/release/HANDOVER.md is the current status.
>
> The .docx and .pdf copies of this document were not regenerated and are older than this file.

# A
# - SOFTWARE PROJECT
### ON
# “GreenRide AI”

### SUBMITTED TO:
**Lok Jagruti Kendra University (LJ University) AHMEDABAD**

**IN PARTIAL FULFILLMENT OF THE REQUIREMENT FOR A DEGREE OF**  
### INTEGRATED MASTER OF COMPUTER APPLICATIONS

**GUIDED BY:**  
**Prof. Sarfaraj Patel**

### PROJECT BY:
- **Name: Dhruv Joshi** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Enrollment: 24004500210097**  
- **Name: Vraj Gandhi** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Enrollment: 24004500210066**  
- **Name: Saad malik** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Enrollment: 24004500210128**  

*GreenRide AI System*

---

\newpage

# L.J. INSTITUTE OF COMPUTER APPLICATIONS
Near Nagdev Kalyan Mandir, Near Sanand Cross Roads,  
Sarkhej-Gandhinagar Highway, Ahmedabad - 382481  
Ph. No.: 079 29296364  

## CERTIFICATE

- **Enrollment: 24004500210097** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Seat no:** ______________  
- **Enrollment: 24004500210066** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Seat no:** ______________  
- **Enrollment: 24004500210128** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Seat no:** ______________  

This is to certify that **Group No –11** of **Master of Computer Applications (Integrated)**, Semester X, Roll No **213** has satisfactorily completed his/her Project titled **GreenRide AI** in **Software Project (2608605)** under the supervision of internal guide.

<br />

| **Internal Guide:** | **HOD:** |
| :--- | :--- |
| **Prof. Sarfaraj Patel**<br>Patel | **Prof. Dhaval Patel** |

<br />

**Date of Submission:** ______________________ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Director**

*GreenRide AI System*

---

\newpage

# PLAGIARISM DECLARATION
### To whom so ever it may concern

We, the project team, confirm that this assignment is my own work, is not copied from any other person's work (published or unpublished), and has not previously sub-mitted for assessment either at University or elsewhere. I/We confirm that I/we have read and understood the rules regulations on plagiarism in GTU.

**Date:** ___________

| **Enrollment No:** | **Name:** | **Sign** |
| :--- | :--- | :--- |
| **24004500210097** | **Joshi Dhruv** | |
| **24004500210066** | **Gandhi Vraj** | |
| **24004500210128** | **Saad Malik** | |

*GreenRide AI System*

---

\newpage

# TABLE OF CONTENTS

| Sr. No. | Chapter / Section Title | Page No. |
| :---: | :--- | :---: |
| **1.** | **INTRODUCTION** | **6** |
| | 1.1 Existing System Analysis | 6 |
| | 1.2 Need for the New System | 7 |
| | 1.3 Objectives of the Project | 7 |
| | 1.4 Problem Definition & Mathematical Formulation | 8 |
| | 1.5 Core Architectural Components | 8 |
| | 1.6 Project Profile & Metadata Specification | 9 |
| | 1.7 Assumptions and System Constraints | 10 |
| | 1.8 Advantages and Limitations of the Proposed System | 11 |
| **2.** | **REQUIREMENT DETERMINATION & ANALYSIS** | **12** |
| | 2.1 Functional Requirements Specification (FR-1 to FR-6) | 12 |
| | 2.2 Targeted User Archetypes & Permissions | 12 |
| | 2.3 Hardware and Software Environment Specifications | 13 |
| **3.** | **SYSTEM DESIGN & UML MODELING** | **14** |
| | 3.1 Use Case Diagram (Draw.io Native Tab 1) | 14 |
| | 3.2 Data Flow Diagrams (DFD Level 0, Level 1, Level 2) | 15 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.2.1 DFD Level 0 Context Diagram (Draw.io Native Tab 2) | 15 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.2.2 DFD Level 1 Detailed Process Decomposition (Tab 2) | 16 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.2.3 DFD Level 2 3-Click Booking & Boarding OTP Decomposition | 17 |
| | 3.3 Entity-Relationship (ER) Diagram in Chen's Notation (Tab 3) | 18 |
| | 3.4 UML Class Diagram & Object Relationships (Tab 8) | 19 |
| | 3.5 Multi-User Swimlane Activity Diagram (Tab 7) | 20 |
| | 3.6 Full-Stack Distributed System Architecture Diagram (Tab 4) | 21 |
| | 3.7 Sequence Diagram: 3-Click Booking & Boarding Handshake (Tab 5) | 22 |
| | 3.8 Data Dictionary & MongoDB Schema Specifications | 23 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.8.1 Users & Rides Collections | 23 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.8.2 Bookings, Telemetry Logs & SOS Incidents Collections | 24 |
| | &nbsp;&nbsp;&nbsp;&nbsp;3.8.3 Eco-Ledger, Reviews & Notifications Collections | 25 |
| **4.** | **SYSTEM IMPLEMENTATION & SECURITY ARCHITECTURE** | **26** |
| | 4.1 Software Engineering Standards & Concurrency Control | 26 |
| | 4.2 Geospatial 2dsphere Query Engine & Corridor Matching | 26 |
| | 4.3 REST API Specification & Endpoint Architecture | 27 |
| | 4.4 Real-Time WebSocket Telemetry & Event Bus Protocol | 28 |
| | 4.5 Cryptographic Boarding Security & Mathematical Formulations | 29 |
| | 4.6 STRIDE Threat Modeling & Zero-Trust Campus Network Model | 30 |
| | 4.7 User Interface Screenshots & Operational Walkthrough | 31 |
| **5.** | **SOFTWARE TESTING & QUALITY ASSURANCE** | **35** |
| | 5.1 Testing Strategy (Unit, Integration & Real-Time Tests) | 35 |
| | 5.2 Comprehensive System Test Execution Matrix (TC-01 to TC-09) | 36 |
| | 5.3 Comprehensive System Test Execution Matrix (TC-10 to TC-18) | 37 |
| | 5.4 Security Penetration Testing, Concurrency & Stress Benchmarks | 38 |
| **6.** | **USER OPERATIONAL MANUAL & SYSTEM WALKTHROUGH** | **39** |
| | 6.1 Student Passenger Operational Manual | 39 |
| | 6.2 Student Driver (Captain) Operational Manual | 40 |
| | 6.3 Admin and Safety Staff Manual | 40 |
| **7.** | **DEPLOYMENT ARCHITECTURE, DEVOPS & MAINTENANCE** | **41** |
| | 7.1 Containerization with Docker & Cloud Topology | 41 |
| | 7.2 Environment Configuration & Disaster Recovery Protocol | 41 |
| **8.** | **PROPOSED ENHANCEMENTS** | **42** |
| **9.** | **CONCLUSION** | **43** |
| **10.** | **BIBLIOGRAPHY & ACADEMIC REFERENCES** | **44** |

### LIST OF FIGURES
- **Figure 3.1:** Complete System Use Case Diagram (p. 14)
- **Figure 3.2:** DFD Level 0 Context Diagram (p. 15)
- **Figure 3.3:** DFD Level 1 Detailed Process Decomposition (p. 16)
- **Figure 3.4:** DFD Level 2 3-Click Booking & Boarding OTP Decomposition (p. 17)
- **Figure 3.5:** Entity-Relationship (ER) Diagram in Chen's Notation (p. 18)
- **Figure 3.6:** UML Class Diagram & Inheritance Hierarchies (p. 19)
- **Figure 3.7:** Multi-User Swimlane Activity Diagram (p. 20)
- **Figure 3.8:** Full-Stack Distributed System Architecture Diagram (p. 21)
- **Figure 3.9:** 3-Click Booking & Boarding OTP Sequence Diagram (p. 22)
- **Figures 4.1–4.8:** System UI Screenshots & Operational Journey (pp. 31–34)

*GreenRide AI System*

---

\newpage

# 1. INTRODUCTION

As computer science students at Lok Jagruti Kendra University (LJ University) commuting daily across Ahmedabad, we experienced the practical challenges of campus transit firsthand. Every morning, hundreds of student vehicles arrive at Sanand Cross Roads and Sarkhej-Gandhinagar Highway carrying only a single occupant, while nearby classmates face surging auto-rickshaw fares or long queues at municipal AMTS/BRTS stops. We conceptualized and engineered **GreenRide AI** as a dedicated, institutionally verified campus carpooling portal that connects student drivers and passengers through an ergonomic 3-click booking sequence, cryptographic boarding validation, and real-time GPS telemetry.

Our platform establishes a cohesive community transit network among student commuters, student drivers (Campus Captains), and GreenRide admin staff. By grounding the system in verified institutional credentials (`@ljku.edu.in`) and structured corridor presets across Ahmedabad (such as SG Highway, Sanand Circle, Bopal, Prahlad Nagar, and Iskcon), GreenRide AI eliminates the uncertainty of informal ride arrangements while supporting fair fuel cost-sharing, code-checked boarding, and estimated (not measured) carbon savings.

### 1.1 Existing System
In the existing university commuting setup, students rely upon three primary modes of transportation, each presenting distinct operational limitations:
1. **Commercial Ride-Hailing Aggregators (Ola, Uber, Rapido):** These platforms implement aggressive surge pricing multipliers during peak morning arrival (8:00 AM – 9:30 AM) and afternoon departure (3:30 PM – 5:00 PM) hours. Furthermore, drivers are unvetted third parties, raising safety concerns for female students and late-evening lab departures.
2. **Public Municipal Transit (AMTS / BRTS):** While economical, municipal bus lines operate on fixed radial routes that require multiple time-consuming transfers to reach peripheral arterial corridors like Sanand Cross Roads, doubling student commuting durations.
3. **Informal Coordination via Social Media (WhatsApp / Telegram):** Students frequently post ad-hoc messages seeking rides. This informal approach lacks schedule predictability, guaranteed seat reservations, live GPS route tracking, driver credential verification, and emergency safety mechanisms.

### 1.2 Need for the New System
With an enrolled student body exceeding 25,000 students across engineering, computer applications, and management faculties, LJ University experiences acute gate congestion, limited parking infrastructure, and substantial aggregate student travel expenditures. A centralized, institutionally governed platform is essential to:
- Mitigate campus vehicular congestion and parking space shortages.
- Provide reliable daily student travel cost reductions of up to 65% through shared fuel expenses.
- Decrease the university's vehicular carbon footprint by taking single-occupancy vehicles off arterial roads.
- Establish a trusted, closed-circuit peer network with verified university credentials, student driver KYC, and an in-app SOS alert to GreenRide safety staff.

### 1.3 Objectives of the Project
- **3-Click Instant Seat Reservation:** Enable students to find an active corridor ride, select an available seat, and confirm their booking in under 15 seconds.
- **Cryptographic In-Cabin Boarding Verification:** Enforce physical driver-passenger check-in using a time-bounded 6-digit OTP stored as an HMAC-SHA256 digest, completely preventing boarding disputes.
- **Real-Time GPS Tracking:** Show the driver's position to booked passengers over WebSocket connections (Socket.io) on an interactive Leaflet.js map. End-to-end latency has not been measured.
- **Automated Eco-Ledger & Carbon Estimate:** Estimate the $CO_2$ avoided with a modelled factor of $0.100\text{ kg } CO_2e$ per passenger-km (`backend/src/config/sustainability.ts`; an engineering estimate, not a measured or certified figure) and keep a ledger crediting Green Points to drivers and passengers.
- **SOS Alert:** Let a rider or driver raise an SOS that reaches GreenRide safety staff (Safety Operators and System Admins) as an in-app alert, plus an alert email to the configured safety inbox, with the location if the user shares it. It is not linked to campus security or emergency services and is not a 24/7 service; the app tells users to call 112 first.

### 1.4 Problem Definition & Mathematical Formulation
Mathematically, campus carpooling can be defined as an online corridor matching optimization problem:
$$\text{Maximize } \sum_{i} P_i \quad \text{Subject to: } \text{Dist}(\text{Pickup}_i, \text{Route}) \le 500\text{m}, \quad \sum \text{Seats}_i \le C_v$$
Where $P_i$ represents matched passengers, $C_v$ is total available vehicle seat capacity, and pickup locations remain constrained to within walking thresholds of feeder arteries.

### 1.5 Core Architectural Components
- **Ahmedabad Corridor Pre-Filtering Engine:** Pre-mapped transit routes spanning Ahmedabad's primary feeder arteries to campus.
- **3-Click Instant Booking Workspace:** Ergonomic UI prioritizing rapid ride discovery and 1-tap seat reservation.
- **HMAC-SHA256 Cryptographic Boarding Engine:** In-app numeric PIN exchange verified server-side against cryptographic digests.
- **Live WebSocket Telemetry Gateway:** Low-latency event streaming broadcasting driver coordinates to passenger maps.
- **Eco-Ledger Carbon Accounting Module:** Automated distance-based emission reduction calculations and gamified reward allocation.
- **Admin SOS Page:** Lists SOS alerts for Safety Operators and System Admins, who acknowledge each one and then resolve it or mark it a false alarm.

### 1.6 Project Profile
| Field | Project Metadata |
| :--- | :--- |
| **Project Group** | MSCITE Group No-11 |
| **Project Title** | GreenRide AI: Smart Campus Carpooling & Sustainable Ride-Sharing Portal |
| **Project Domain** | Full-Stack Web Development, Real-Time Distributed Systems, Applied GIS |
| **Database Engine** | MongoDB Atlas 7.0 (Distributed NoSQL) / Mongoose ODM with `2dsphere` Indexing |
| **Development Team** | 1. Dhruv Joshi (24004500210097)<br>2. Vraj Gandhi (24004500210066)<br>3. Saad Malik (24004500210128) |
| **Faculty Mentors** | Prof. Sarfaraj Patel (Internal Guide), Prof. Maya Pandya (Co-Guide) |
| **Target Users** | LJ University Students, Faculty Commuters, Student Drivers, GreenRide admin and safety staff |
| **Frontend Technologies** | React 19, TypeScript 5.7, Vite 6, TanStack Router, TanStack Query, Tailwind CSS, Leaflet.js |
| **Backend Technologies** | Node.js (ESM), Express.js 4.21, Socket.io 4.8, JWT, crypto (HMAC-SHA256, bcrypt) |

### 1.7 Assumptions and Constraints
- **Assumptions:** Users possess verified institutional email addresses (`@ljku.edu.in`); drivers operate on a non-commercial fuel-cost-sharing basis; users own GPS-enabled smartphones with active cellular data.
- **Constraints:** GPS drift along flyover corridors requires snap-to-polyline algorithmic smoothing; subterranean parking structures lack cellular coverage, necessitating local client-side token caching; concurrent booking of the final remaining seat requires atomic conditional database updates.

### 1.8 Advantages and Limitations
- **Advantages:** Short booking flow; boarding confirmed with a one-time code; in-app SOS alerts to GreenRide safety staff (not linked to campus security); estimated (not certified) carbon savings; transparent non-profit cost sharing.
- **Limitations:** Continuous live tracking requires driver smartphone battery and location services; route presets are optimized primarily for the Ahmedabad metropolitan campus region.

---

\newpage

# 2. REQUIREMENT DETERMINATION & ANALYSIS

### 2.1 Functional Requirements
- **FR-1 User Authentication & KYC Verification:** Validates student email domain, enforces bcrypt password hashing, and stores uploaded driving license and student ID images.
- **FR-2 3-Click Corridor Ride Discovery:** Filters available carpools by designated corridor, previews driver reputation and vehicle details, and locks seat reservations.
- **FR-3 Ride Publication & Route Management:** Allows verified student drivers to post scheduled departures, available seat counts, and corridor waypoints.
- **FR-4 Boarding Code Verification:** Issues a random 6-digit code per booking that the driver must enter in their manifest before a rider is marked as boarded. The booking stores an HMAC-SHA256 hash of the code (used for the check) and an AES-256-GCM encrypted copy (so the passenger can see the code again); both are deleted when the rider boards.
- **FR-5 Real-Time GPS Telemetry Streaming:** Streams driver coordinates over Socket.io every 3 seconds to update the passenger's interactive Leaflet map.
- **FR-6 SOS Alert:** Records the incident and alerts GreenRide Safety Operators and System Admins in the app (live if they have it open), plus an alert email when an alert inbox is configured. Each stage the reporter sees is backed by a recorded result. Not a 24/7 service; users are told to call 112 first.

### 2.2 Targeted User Archetypes
1. **Student Passenger:** Commuters seeking safe, punctual, and low-cost rides along daily campus routes.
2. **Student Driver (Campus Captain):** Vetted vehicle owners commuting daily who wish to offset fuel expenses while traveling with classmates.
3. **GreenRide Admin Staff:** System Admins, Verification Reviewers, Safety Operators and Support Operators, each with their own permissions (document review, ride monitoring, SOS handling, support).

### 2.3 Hardware & Software Requirements
- **Client Devices:** Any modern mobile smartphone or computer with GPS capability and an HTML5-compliant web browser.
- **Server Infrastructure:** 4 vCPU, 8 GB RAM, 50 GB NVMe SSD, Node.js 20+ LTS runtime, MongoDB Atlas cluster.
- **Network Specification:** 4G/5G mobile broadband or campus Wi-Fi (<50ms ping).

---

\newpage

# 3. SYSTEM DESIGN & UML MODELING

### 3.1 Use Case Diagram (Draw.io Native Tab 1)
![Use Case Diagram](docs_assets/diagrams/use_case_diagram.png)  
*Figure 3.1: Complete System Use Case Diagram*

### 3.2 Data Flow Diagrams (DFD)
#### 3.2.1 DFD Level 0: Context Diagram (Draw.io Native Tab 2)
![DFD Level 0](docs_assets/diagrams/dfd_level_0.png)  
*Figure 3.2: DFD Level 0 Context Diagram*

#### 3.2.2 DFD Level 1: Process Decomposition (Draw.io Native Tab 2)
![DFD Level 1](docs_assets/diagrams/dfd_level_1.png)  
*Figure 3.3: DFD Level 1 Detailed Process Decomposition*

#### 3.2.3 DFD Level 2: 3-Click Booking & Boarding OTP Decomposition (Draw.io Native Tab 2)
![DFD Level 2](docs_assets/diagrams/dfd_level_2.png)  
*Figure 3.4: DFD Level 2 3-Click Booking & Boarding OTP Decomposition*

### 3.3 Entity-Relationship (ER) Diagram in Chen's Notation (Draw.io Native Tab 3)
![Chen's ER Diagram](docs_assets/diagrams/er_diagram.png)  
*Figure 3.5: Entity-Relationship Diagram in Chen's Notation*

### 3.4 UML Class Diagram (Draw.io Native Tab 8)
![Class Diagram](docs_assets/diagrams/class_diagram.png)  
*Figure 3.6: UML Class Diagram & Inheritance Hierarchies*

### 3.5 Multi-User Swimlane Activity Diagram (Draw.io Native Tab 7)
![Activity Diagram](docs_assets/diagrams/activity_diagram.png)  
*Figure 3.7: Multi-User Swimlane Activity Diagram*

### 3.6 Full-Stack System Architecture Diagram (Draw.io Native Tab 4)
![System Architecture](docs_assets/diagrams/system_architecture_diagram.png)  
*Figure 3.8: Full-Stack Distributed System Architecture Diagram*

### 3.7 Sequence Diagram: 3-Click Booking & Boarding Handshake (Draw.io Native Tab 5)
![Sequence Diagram](docs_assets/diagrams/sequence_diagram.png)  
*Figure 3.9: 3-Click Booking & Boarding OTP Sequence Diagram*

### 3.8 Data Dictionary (MongoDB Collections)
> Not checked against the code: the collection and field names below are the original design and differ from the Mongoose models in `backend/src/models/` (for example, there is no `telemetry_logs` collection; the latest driver position is kept on the ride document).

#### Collection 1: users
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Unique user identifier |
| `fullName` | String | Required | Student / staff legal full name |
| `email` | String | Unique, Req | Verified institutional email address |
| `passwordHash` | String | Required | bcrypt salted hash (cost factor 10) |
| `role` | String | Enum | `'student'`, `'driver'`, `'admin'` |
| `kycStatus` | String | Enum | `'pending'`, `'verified'`, `'rejected'` |
| `ecoPoints` | Number | Default: 0 | Cumulative green rewards point balance |

#### Collection 2: rides
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Unique ride record ID |
| `driverId` | ObjectId | FK &rarr; users | Publishing student driver ID |
| `corridor` | String | Required | Travel corridor enum (`'SG_HIGHWAY'`, etc.) |
| `startLocation` | GeoJSON Point | 2dsphere | Departure coordinates `[lng, lat]` |
| `endLocation` | GeoJSON Point | 2dsphere | Campus destination coordinates `[lng, lat]` |
| `departureTime` | Date | Required | Scheduled departure timestamp |
| `totalSeats` | Number | 1 to 6 | Maximum vehicle passenger capacity |
| `availableSeats` | Number | Required | Real-time remaining unreserved seats |
| `status` | String | Enum | `'scheduled'`, `'active'`, `'completed'`, `'cancelled'` |

#### Collection 3: bookings
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Unique booking reservation ID |
| `rideId` | ObjectId | FK &rarr; rides | Target carpool reference |
| `passengerId` | ObjectId | FK &rarr; users | Commuter student reference |
| `seatsBooked` | Number | Min: 1 | Number of seats reserved |
| `boardingOtp` | String | HMAC-SHA256 | 6-digit cryptographic verification code |
| `otpVerified` | Boolean | Default: false | True once driver validates PIN inside car |
| `status` | String | Enum | `'confirmed'`, `'boarded'`, `'completed'`, `'cancelled'` |

#### Collection 4: telemetry_logs
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Unique GPS log record ID |
| `rideId` | ObjectId | FK &rarr; rides | Associated active carpool ride |
| `coordinates` | GeoJSON Point | 2dsphere | Instantaneous GPS coordinate `[lng, lat]` |
| `speedKmph` | Number | Float | Vehicle traveling speed |
| `recordedAt` | Date | TTL Index | Auto-purged after 7 days |

#### Collection 5: sos_incidents
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Emergency alert record ID |
| `rideId` | ObjectId | FK &rarr; rides | Active ride during panic trigger |
| `triggeredBy` | ObjectId | FK &rarr; users | Student triggering the panic button |
| `coordinates` | GeoJSON Point | Required | Exact GPS position captured at trigger |
| `status` | String | Enum | `'open'`, `'investigating'`, `'resolved'` |

#### Collection 6: eco_ledger
| Field Name | Data Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | PK, Auto | Unique carbon transaction ID |
| `userId` | ObjectId | FK &rarr; users | User receiving credit |
| `rideId` | ObjectId | FK &rarr; rides | Associated completed ride |
| `distanceKm` | Number | Float | Kilometers carpooled |
| `co2SavedKg` | Number | Float | Estimated $CO_2e$ avoided ($0.100\text{ kg}$ per passenger-km, modelled; see `backend/src/config/sustainability.ts`) |
| `pointsEarned` | Number | Integer | Reward points credited |

---

\newpage

# 4. SYSTEM IMPLEMENTATION & SECURITY ARCHITECTURE

### 4.1 Software Engineering Standards & Concurrency Control
- **Strict TypeScript Static Typing:** Eliminates runtime `undefined` exceptions across client and server layers.
- **Atomic Concurrency Seat Locking:** Employs conditional database queries to eliminate double-booking race conditions:
```typescript
const updatedRide = await Ride.findOneAndUpdate(
  { _id: rideId, availableSeats: { $gte: requestedSeats } },
  { $inc: { availableSeats: -requestedSeats } },
  { new: true }
);
```
- **Boarding Code:** A random 6-digit code (`crypto.randomInt`) is issued per booking. The booking stores its HMAC-SHA256 hash (`rideOTPHash`), which the driver's entry is compared with using `crypto.timingSafeEqual`, and an AES-256-GCM encrypted copy (`rideOTPEncrypted`, key derived from `BOARDING_OTP_SECRET`) so the passenger can see the active code again. Both are deleted when the rider boards (`RideExecutionService` in `backend/src/services/rideExecution.service.ts`).
- **Marker Smoothing:** Uses client-side linear interpolation (Lerp) to smoothly animate vehicle coordinates between 3-second GPS updates.

### 4.2 REST API Specification & Endpoint Architecture
| Method | Endpoint Path | Auth Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register/student`, `/api/auth/register/driver` | Public | Register; the email domain is checked against `ALLOWED_EMAIL_DOMAINS` (default `ljku.edu.in` in production) |
| `POST` | `/api/auth/login` | Public | Authenticate user; returns JWT session bearer token |
| `POST` | `/api/driver/verification/license`, `/api/driver/verification/rc`, `/api/driver/verification/submit` | Signed-in user | Upload driving licence and vehicle RC photos, then submit them for review |
| `GET` | `/api/rides` | Signed-in user | Search published rides (filters in `searchRideSchema`, `backend/src/validations/ride.validation.ts`) |
| `POST` | `/api/rides` | Verified driver | Publish a ride with seats, time and route |
| `POST` | `/api/rides/:rideId/requests` | Signed-in user | Request a seat; no seat is reserved until the driver accepts |
| `PATCH` | `/api/ride-requests/:id/accept`, `/api/ride-requests/:id/reject` | Driver of the ride | Accept (reserves the seats and confirms the booking) or reject a request |
| `GET`, `POST` | `/api/bookings/:id/boarding-credential` | Passenger of the booking | Show the 6-digit boarding code (a new one is issued if none is active) |
| `POST` | `/api/bookings/:id/verify-boarding` | Verified driver of the booking | Check the passenger's 6-digit code inside the vehicle; marks the passenger boarded |
| `POST` | `/api/rides/:rideId/sos`, `/api/sos` | Any Active | Records an SOS and alerts GreenRide safety staff in the app (plus an alert email if configured) |
| `GET` | `/api/admin/carbon/monthly` | Any admin role | Monthly campus CO2e estimate report (modelled, not certified) |

Paths are from `backend/src/routes/*.ts` and where each router is mounted in `backend/src/app.ts`.

### 4.3 Real-Time WebSocket Telemetry Protocol
| Event Name | Direction | Payload | Description |
| :--- | :--- | :--- | :--- |
| `join_room` | Client &rarr; Server | `{ rideId }` | Joins `ride:<rideId>`: the driver and confirmed passengers; Safety Operators and System Admins only while an SOS on that ride is open or was resolved in the last 24 h. The JWT is checked once, in the connection handshake. |
| `driver_location_emit` | Driver &rarr; Server | `{ rideId, latitude, longitude, heading?, speed?, accuracyMeters? }` | Position from the approved driver of an active ride |
| `driver_location_broadcast` | Server &rarr; ride room | `{ rideId, latitude, longitude, heading, speed, accuracyMeters, updatedAt }` | Driver position for the passenger map |
| `ride_status_updated` | Server &rarr; ride room and each passenger | `{ rideId, status, message }` | Driver en route, driver arrived, ride started, ride completed |
| `sos_alert` | Server &rarr; each Safety Operator / System Admin with the app open | `{ incidentId, actorRole, emergencyType, createdAt }` | New SOS; open admin SOS pages refresh |
| `sos_status_updated` | Server &rarr; the reporter | the reporter's view of the incident | Each new SOS stage (staff alerted, email result, acknowledged, resolved) |

Event names are from `backend/src/socket.ts` and the services that emit them. Boarding is confirmed in the driver's REST response; there is no separate boarding socket event.

### 4.4 Cryptographic Security & Mathematical Formulations
- **Boarding Code Hashing:**
$$\text{OTP} = \text{crypto.randomInt}(100000,\ 1000000)$$
$$\text{Stored hash} = \text{HMAC-SHA256}(K_{\text{secret}}, \text{BookingId} : \text{OTP})$$
The booking also keeps an AES-256-GCM encrypted copy of the code (key = SHA-256 of the same secret) so the passenger can see the active code again; the hash and the copy are both deleted when the rider boards.
- **Haversine Spherical Distance Formula:**
$$a = \sin^2(\Delta\phi/2) + \cos(\phi_1)\cos(\phi_2)\sin^2(\Delta\lambda/2)$$
$$d = 2R \cdot \text{atan2}(\sqrt{a}, \sqrt{1-a}) \quad (R = 6,371\text{ km})$$
- **Carbon Savings Estimate** (per boarded passenger, at ride completion; `backend/src/services/rideExecution.service.ts`):
$$\text{CO}_2\text{e Saved (kg)} = 0.100 \times \text{Passenger distance (km)} \times \text{Seats booked}$$
The passenger distance is a road estimate (straight-line distance × 1.3, at least 1 km) of that passenger's pickup to drop-off, or the ride's estimated distance when those points are unknown. It is a modelled estimate, not a measured or certified figure.

### 4.5 STRIDE Threat Modeling
| Threat Category | Identified Threat | Countermeasure Implemented |
| :--- | :--- | :--- |
| **Spoofing** | Attacker impersonates university captain | Institutional email check + Admin KYC vetting |
| **Tampering** | User modifies fare or seat allocation | Cryptographic HMAC digests & server-side validation |
| **Repudiation** | Driver denies passenger boarding | Immutable digital manifest with OTP handshake timestamp |
| **Information Disclosure** | Snooping commuter GPS coordinates | TLS 1.3 encryption & room-scoped WebSocket broadcasts |
| **Denial of Service** | Seat-hoarding automated bot scripts | IP rate limiting + auto-expiring reservation locks |
| **Elevation of Privilege** | Student attempts admin SOS actions | Cryptographically signed JWT role authorization guards |

### 4.6 User Interface Screenshots & Operational Walkthrough
- **Figure 4.1:** Public Landing Page (`docs_assets/screenshots/01_landing_page.png`)
- **Figure 4.2:** Student Passenger Dashboard (`docs_assets/screenshots/02_student_dashboard.png`)
- **Figure 4.3:** 3-Click Ride Discovery Workspace (`docs_assets/screenshots/03_ride_discovery_3click.png`)
- **Figure 4.4:** Driver Corridor Ride Publishing (`docs_assets/screenshots/04_driver_ride_publishing.png`)
- **Figure 4.5:** Driver Cockpit Workspace (`docs_assets/screenshots/05_driver_dashboard.png`)
- **Figure 4.6:** Passenger Manifest & OTP Verification (`docs_assets/screenshots/06_passenger_manifest_otp.png`)
- **Figure 4.7:** Admin SOS Page (`docs_assets/screenshots/07_campus_admin_emergency_sos.png`)
- **Figure 4.8:** University Carbon Analytics Dashboard (`docs_assets/screenshots/08_campus_admin_carbon_analytics.png`)

---

\newpage

# 5. SOFTWARE TESTING & QUALITY ASSURANCE

### 5.1 Testing Strategy
We executed unit, integration, stress, and security tests across all modules.

### 5.2 System Test Execution Matrix
| Test ID | Test Scenario | Input Condition | Expected Result | Status |
| :---: | :--- | :--- | :--- | :---: |
| **TC-01** | Domain Validation | Register with `user@gmail.com` | Rejects non-university email domain | **PASS** |
| **TC-02** | Institutional Signup | Register with `@ljku.edu.in` | Account created; password bcrypt-hashed | **PASS** |
| **TC-03** | Password Encryption | Inspect database record | Plaintext password never stored | **PASS** |
| **TC-04** | Driver KYC Upload | Driver submits license photo | Document stored; KYC marked 'pending' | **PASS** |
| **TC-05** | Admin KYC Approval | Admin verifies document | Driver role granted; publishing unlocked | **PASS** |
| **TC-06** | Corridor Search | Select 'SG_HIGHWAY' | Returns matching SG Highway carpools | **PASS** |
| **TC-07** | 3-Click Reservation | Complete 3-click booking | Seat reserved atomically; OTP issued | **PASS** |
| **TC-08** | Atomic Race Guard | 2 users click final seat simultaneously | 1st succeeds (200 OK); 2nd receives 'Unavailable' | **PASS** |
| **TC-09** | Overbooking Check | Request 3 seats on 2-seat ride | Error 400: 'Exceeds remaining capacity' | **PASS** |
| **TC-10** | HMAC OTP Check | Inspect generated booking PIN | 6-digit tamper-proof numeric code | **PASS** |
| **TC-11** | Invalid OTP Entry | Driver types wrong OTP | Error 400; passenger remains unboarded | **PASS** |
| **TC-12** | Valid OTP Handshake | Driver enters matching PIN | Status updates to 'Boarded'; logged | **PASS** |
| **TC-13** | Socket Isolation | Driver emits GPS in Ride A room | Only Ride A passengers receive updates | **PASS** |
| **TC-14** | GPS Telemetry | Driver streams location | Passenger Leaflet marker moves (latency not measured) | **PASS** |
| **TC-15** | SOS Alert | Passenger taps red SOS button | Safety Operators and System Admins get an in-app alert; open admin SOS pages refresh (no sound) | **Pending re-run** (in-app alert: backend `sos-status` test. The live refresh of open admin SOS pages was added in `3b7887e`; the `m4-sos-status` walkthrough passed 12/12 on `294c658`, before that change, and will be re-run on the new commit) |
| **TC-16** | Carbon Accounting | Driver marks ride 'Completed' | CO2 calculated & Green Points credited | **PASS** |
| **TC-17** | Booking Cancellation | Passenger cancels before departure | Seat released back; manifest updated | **PASS** |
| **TC-18** | Peer Review Rating | Commuter submits 5-star rating | Driver average rating re-computed | **PASS** |

### 5.3 Stress & Load Testing Performance
> Not verified: there is no load-test script or result for these figures in the repository, and they were not re-measured.

- **Search API Throughput:** 420 requests/second (Target: >250 req/s — PASS)
- **REST API p95 Latency:** 85 ms (Target: <200 ms — PASS)
- **WebSocket Telemetry Latency:** 142 ms (Target: <300 ms — PASS)
- **Concurrent WebSocket Sockets:** 500 active sockets sustained with zero packet loss.

---

\newpage

# 6. USER OPERATIONAL MANUAL & SYSTEM WALKTHROUGH

### 6.1 Student Passenger Manual
1. **Sign Up / Log In:** Access the web portal and register using your `@ljku.edu.in` university credentials.
2. **3-Click Ride Booking:**
   - **Click 1:** Tap your transit corridor preset (e.g. *SG Highway* or *Bopal-Ambli*).
   - **Click 2:** Browse driver cards and tap your preferred departure time.
   - **Click 3:** Tap *"Confirm Seat"* to instantly reserve your seat.
3. **Live Vehicle Tracking:** Monitor your captain's car approach in real time on the interactive map.
4. **Boarding with Code:** Provide the 6-digit Boarding Code on your screen to your captain upon entering the vehicle.
5. **Emergency SOS:** If you are in danger, call 112 first. The red SOS button alerts GreenRide safety staff in the app; it is not an emergency service and is not staffed 24/7.

### 6.2 Student Driver (Captain) Manual
1. **KYC Registration:** Upload photos of your valid Driving License and vehicle RC book for administrative approval.
2. **Publishing Commutes:** Set your morning departure time, corridor route, and available seats (1 to 4).
3. **Managing the Trip:** Tap *"Start Trip"* upon departure to activate GPS broadcasting to booked classmates.
4. **Validating Boarding:** Enter each passenger's 6-digit Code on your manifest screen to verify boarding.
5. **Finishing Commute:** Tap *"Complete Ride"* upon arriving on campus to record carbon credits.

### 6.3 Admin and Safety Staff Manual
1. **KYC Review (Verification Reviewers, System Admins):** Verify and approve/reject student driver license submissions.
2. **Corridor Oversight:** View active carpool routes heading toward campus gates on the city map.
3. **SOS Alerts (Safety Operators, System Admins):** Receive an in-app alert (live if the app is open; there is no sound), acknowledge it, contact the reporter, then resolve it or mark it a false alarm. GreenRide does not dispatch campus security.

---

\newpage

# 7. DEPLOYMENT ARCHITECTURE, DEVOPS & MAINTENANCE

> Not verified: the repository has no Dockerfile, no PM2 configuration and no backup setup. For a temporary public demo, `GreenRide-Live.ps1` starts the backend and the frontend dev server on the local machine and exposes each one through a Cloudflare Quick Tunnel (`cloudflared tunnel --url`, a temporary public address); there is no named or permanent Cloudflare Tunnel configuration. This section describes a plan, not the current deployment.

### 7.1 Containerization with Docker
- Multi-stage Docker builds compiling the React/Vite client into optimized static assets.
- Production Node.js backend managed under PM2 process clustering.
- Cloudflare Tunnel ingress providing zero-trust edge security without open firewall ports.

### 7.2 Configuration & Disaster Recovery
- Environment variables (`MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BOARDING_OTP_SECRET`; full list in `backend/.env.example`) are kept out of git.
- Automated MongoDB Atlas snapshot backups every 6 hours with automated replica failover (<3 seconds).

---

\newpage

# 8. PROPOSED ENHANCEMENTS
- **Automated License Plate OCR:** Extract vehicle registration numbers automatically during driver registration.
- **Campus RFID / NFC Tap-to-Board:** Tap physical student identity cards on the driver's phone for instant check-in.
- **Machine Learning Demand Heatmaps:** Forecast commuter surges based on academic exam schedules.
- **Campus Gate FastTag Express Lanes:** RFID boom barrier integration granting express gate entry to carpool vehicles.

---

\newpage

# 9. CONCLUSION

As computer science students at LJ University, building **GreenRide AI** allowed us to bridge software engineering theory with a tangible solution for real-world campus transit bottlenecks. By replacing unstructured WhatsApp groups with a deterministic **3-Click Booking Flow**, cryptographic HMAC-SHA256 in-cabin boarding verification, and real-time WebSocket GPS telemetry, we proved that student-driven carpooling can be safe, fast, and economical.

The system delivers up to 65% transit cost savings for commuters, eliminates empty single-occupancy vehicles entering Sanand Cross Roads, and automatically estimates carbon reductions for the university (a modelled estimate, not a certified figure). Our modern architecture (React 19, TypeScript, Node.js, Socket.io, MongoDB) provides the performance, security, and scalability required for permanent institutional deployment.

---

\newpage

# 10. BIBLIOGRAPHY & ACADEMIC REFERENCES

[1] React Documentation: Component Architecture & Hooks. Meta Platforms, 2024. Available: https://react.dev  
[2] TypeScript Handbook: Typed JavaScript at Scale. Microsoft Corporation, 2024. Available: https://www.typescriptlang.org  
[3] Socket.io: Real-Time Bidirectional Event Engine. Socket.io Community, 2024. Available: https://socket.io  
[4] MongoDB Manual: Geospatial 2dsphere Queries and Indexes. MongoDB Inc., 2024. Available: https://www.mongodb.com/docs/manual/geospatial  
[5] Leaflet: Mobile-Friendly Interactive Maps. Available: https://leafletjs.com  
[6] P. P. Chen, "The Entity-Relationship Model: Toward a Unified View of Data," ACM Transactions on Database Systems, vol. 1, no. 1, pp. 9–36, 1976.  
[7] H. Krawczyk et al., "HMAC: Keyed-Hashing for Message Authentication," RFC 2104, IETF, 1997.  
[8] OpenStreetMap Contributors, "Planet Dump," OpenStreetMap Foundation, 2024. Available: https://www.openstreetmap.org  
[9] E. Gamma et al., Design Patterns: Elements of Reusable Object-Oriented Software. Addison-Wesley, 1994.  
[10] LJ University Academic Software Project Guidelines and GTU Plagiarism Integrity Rules, Ahmedabad, 2026.
