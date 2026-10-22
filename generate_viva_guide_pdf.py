import os
import sys
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))

        # Header (pages 2+)
        if self._pageNumber > 1:
            self.drawString(40, 810, "GreenRide.AI — Project Review & Viva Preparation Guide")
            self.setStrokeColor(colors.HexColor("#cbd5e1"))
            self.setLineWidth(0.5)
            self.line(40, 804, 555, 804)

        # Footer (all pages)
        self.setStrokeColor(colors.HexColor("#cbd5e1"))
        self.setLineWidth(0.5)
        self.line(40, 36, 555, 36)
        self.drawString(40, 24, "LJ University, Ahmedabad • B.Tech Capstone Project Review")
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(555, 24, page_str)
        self.restoreState()

def build_pdf(filename="GreenRide_AI_Professor_Review_and_Viva_Guide.pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=A4,
        leftMargin=40,
        rightMargin=40,
        topMargin=46,
        bottomMargin=46
    )

    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=20,
        leading=24,
        textColor=colors.HexColor('#064e3b'),
        spaceAfter=4
    )

    subtitle_style = ParagraphStyle(
        'DocSubTitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#047857'),
        spaceAfter=12
    )

    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=13,
        leading=17,
        textColor=colors.HexColor('#065f46'),
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )

    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#0f172a'),
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True
    )

    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor('#1e293b'),
        spaceAfter=6
    )

    bullet_style = ParagraphStyle(
        'Bullet_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=colors.HexColor('#334155'),
        leftIndent=12,
        spaceAfter=3
    )

    callout_text = ParagraphStyle(
        'CalloutText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor('#064e3b')
    )

    quote_text = ParagraphStyle(
        'QuoteText',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=10,
        leading=14.5,
        textColor=colors.HexColor('#1e293b')
    )

    table_header = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11,
        textColor=colors.white
    )

    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor('#334155')
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor('#0f172a')
    )

    story = []

    # 1. Header Card Banner
    banner_data = [
        [
            Paragraph("<b>GreenRide.AI — Project Review & Viva Presentation Guide</b>", ParagraphStyle('BTitle', fontName='Helvetica-Bold', fontSize=16, leading=20, textColor=colors.white)),
        ],
        [
            Paragraph("Verified Institutional Carpooling & Smart Campus Commute Platform • LJ University, Ahmedabad", ParagraphStyle('BSub', fontName='Helvetica', fontSize=9.5, leading=13, textColor=colors.HexColor('#a7f3d0'))),
        ],
        [
            Paragraph("<b>Target Evaluation:</b> B.Tech Semester 5 Capstone Review &nbsp;|&nbsp; <b>Key Domains:</b> Geospatial Corridor Matching, Cryptography, WebSockets, ESG Metrics", ParagraphStyle('BMeta', fontName='Helvetica', fontSize=8, leading=11, textColor=colors.HexColor('#d1fae5'))),
        ]
    ]
    banner_table = Table(banner_data, colWidths=[515])
    banner_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#064e3b')),
        ('TOPPADDING', (0,0), (-1,-1), 10),
        ('BOTTOMPADDING', (0,0), (-1,-1), 10),
        ('LEFTPADDING', (0,0), (-1,-1), 14),
        ('RIGHTPADDING', (0,0), (-1,-1), 14),
        ('CORNERPAD', (0,0), (-1,-1), 6),
    ]))
    story.append(banner_table)
    story.append(Spacer(1, 10))

    # 2. Section: Elevator Pitch
    story.append(Paragraph("1. The 30-Second Elevator Pitch (Start Your Review Here)", h1_style))
    pitch_text = """<b>"Good morning Sir/Ma'am. Our project is GreenRide.AI</b> — a verified, sustainable, campus-focused carpooling platform designed specifically for university students and faculty.<br/><br/>
    Unlike commercial cab applications like Uber or Rapido, GreenRide solves two university-critical pain points: <b>Campus Safety & Trust</b> (by restricting rides strictly to verified university ID holders) and <b>Daily Student Commute Costs & Carbon Footprint</b> (by allowing students traveling along the same corridor to share empty vehicle seats and track institutional CO₂ reduction)."
    """
    pitch_table = Table([[Paragraph(pitch_text, quote_text)]], colWidths=[515])
    pitch_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#f8fafc')),
        ('LINELEFT', (0,0), (-1,-1), 3.5, colors.HexColor('#059669')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('TOPPADDING', (0,0), (-1,-1), 10),
        ('BOTTOMPADDING', (0,0), (-1,-1), 10),
        ('LEFTPADDING', (0,0), (-1,-1), 12),
        ('RIGHTPADDING', (0,0), (-1,-1), 12),
    ]))
    story.append(pitch_table)
    story.append(Spacer(1, 10))

    # 3. Section: Problem & Solution
    story.append(Paragraph("2. Problem Statement vs. Our Solution", h1_style))
    prob_sol_data = [
        [
            Paragraph("<b>Problem: Empty Seats & Parking Congestion</b><br/>Hundreds of students travel alone from areas like Bapunagar, Maninagar, or Vastrapur with 1–3 empty seats, causing severe campus parking bottlenecks every morning.", bullet_style),
            Paragraph("<b>Solution: Closed-Loop Institutional Carpooling</b><br/>Restricts rides to verified university ID holders. Cuts daily travel costs by up to 70% and frees up campus parking capacity.", bullet_style)
        ],
        [
            Paragraph("<b>Problem: Safety & Trust Concerns</b><br/>Students are hesitant to share rides with unverified strangers from public platforms, while auto/cab fares surge heavily during peak hours.", bullet_style),
            Paragraph("<b>Solution: Zero-Plaintext OTP & Live Safety Monitoring</b><br/>Single-use cryptographic PIN boarding, live map tracking, and instant one-tap Emergency SOS alerting campus security desk.", bullet_style)
        ]
    ]
    prob_sol_table = Table(prob_sol_data, colWidths=[252, 253])
    prob_sol_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (0,-1), colors.HexColor('#fffbeb')),
        ('BACKGROUND', (1,0), (1,-1), colors.HexColor('#f0fdf4')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('TOPPADDING', (0,0), (-1,-1), 7),
        ('BOTTOMPADDING', (0,0), (-1,-1), 7),
        ('LEFTPADDING', (0,0), (-1,-1), 9),
        ('RIGHTPADDING', (0,0), (-1,-1), 9),
    ]))
    story.append(prob_sol_table)
    story.append(Spacer(1, 10))

    # 4. Section: Three User Roles
    story.append(Paragraph("3. How the System Works (The 3 Core Roles)", h1_style))
    roles_data = [
        [
            Paragraph("<b>1. Student Passenger</b>", table_cell_bold),
            Paragraph("<b>2. Student / Faculty Driver</b>", table_cell_bold),
            Paragraph("<b>3. Campus Administrator</b>", table_cell_bold),
        ],
        [
            Paragraph("• <b>3-Click Search:</b> Fast landmark or area query (e.g. Bapunagar to LJ Campus).<br/>• <b>Corridor Match:</b> Discovers rides passing near pickup.<br/>• <b>Boarding PIN:</b> 6-digit code for safe verification.<br/>• <b>Live Telemetry:</b> Car moves live on Leaflet map.", table_cell),
            Paragraph("• <b>ID Verification:</b> License + college ID verified by admin.<br/>• <b>Publish Ride:</b> Sets departure time, route, and seats.<br/>• <b>Boarding Gate:</b> Enters student PIN before starting.<br/>• <b>Rewards:</b> Earns Green Points & verified ratings.", table_cell),
            Paragraph("• <b>Trust Gatekeeper:</b> Approves driver licenses & student IDs.<br/>• <b>SOS Incident Console:</b> Real-time incident desk showing live GPS coordinates of distress calls.<br/>• <b>ESG Analytics:</b> Quantifies kg of CO₂ saved.", table_cell),
        ]
    ]
    roles_table = Table(roles_data, colWidths=[171, 172, 172])
    roles_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (0,0), colors.HexColor('#d1fae5')),
        ('BACKGROUND', (1,0), (1,0), colors.HexColor('#dbeafe')),
        ('BACKGROUND', (2,0), (2,0), colors.HexColor('#f3e8ff')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(roles_table)
    story.append(Spacer(1, 12))

    story.append(PageBreak())

    # 5. Section: Technical Highlights
    story.append(Paragraph("4. Key Technical Innovations (What Distinguishes Our Engineering)", h1_style))
    
    note_box = Table([[
        Paragraph("<b>Examiner Note:</b> GreenRide is not a basic CRUD database application. It implements four production-grade algorithms and cryptographic systems:", callout_text)
    ]], colWidths=[515])
    note_box.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#f0fdf4')),
        ('LINELEFT', (0,0), (-1,-1), 3.5, colors.HexColor('#10b981')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#bbf7d0')),
        ('TOPPADDING', (0,0), (-1,-1), 7),
        ('BOTTOMPADDING', (0,0), (-1,-1), 7),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(note_box)
    story.append(Spacer(1, 8))

    tech_points = [
        ("1. Smart Corridor Matching & Direction Safety",
         "Rather than rigid point-to-point radius queries, the backend uses <b>Geoapify and Vector Projection (Haversine corridor)</b>. If a driver commutes <i>Bapunagar (A) ➔ Geeta Mandir (B) ➔ LJ Campus (C)</i>, a student requesting <i>B ➔ C</i> is automatically matched. Crucially, <b>Direction Safety</b> rejects reverse travel requests (<i>C ➔ A</i>) to prevent backwards route matches."),
        
        ("2. Zero-Plaintext Cryptographic Boarding OTP",
         "To eliminate database credential exposure: the 6-digit PIN is <b>never stored as plaintext</b> in MongoDB. The server computes an <b>HMAC-SHA256</b> digest using the <code>bookingId</code> and <code>BOARDING_OTP_SECRET</code>. During boarding, digits are verified via <code>crypto.timingSafeEqual()</code> (immune to CPU timing attacks). To support page reloads, the token is encrypted with <b>AES-256-GCM</b> at rest and completely destroyed upon boarding verification."),
        
        ("3. Low-Latency Real-Time Telemetry (<100ms Socket.io Broadcast)",
         "Drivers broadcast high-frequency GPS updates via WebSocket event <code>driver_location_emit</code>. Observers in the <code>ride:${rideId}</code> room receive updates instantly with sub-100ms latency. A <b>background throttle engine</b> synchronizes to MongoDB once every 10 seconds, eliminating database write bottlenecks while maintaining live map responsiveness."),
        
        ("4. Concurrency & ACID Seat Allocation Safety",
         "Parallel booking attempts for the final available seat are handled via <b>MongoDB isolated replica-set transactions</b>. The first request decrements available seats atomically, and simultaneous duplicate submissions receive clean HTTP 409 conflict errors without overselling capacity.")
    ]

    for title, desc in tech_points:
        story.append(Paragraph(title, h2_style))
        story.append(Paragraph(desc, body_style))

    story.append(Spacer(1, 10))

    # 6. Section: Technology Stack Table
    story.append(Paragraph("5. Full Technology Stack", h1_style))
    stack_data = [
        [
            Paragraph("Layer", table_header),
            Paragraph("Technologies Used", table_header),
            Paragraph("Architectural Purpose", table_header),
        ],
        [
            Paragraph("Frontend", table_cell_bold),
            Paragraph("React, TypeScript, TanStack Start, Tailwind CSS, Vite", table_cell),
            Paragraph("Type-safe full-stack SSR application with responsive mobile-first views.", table_cell),
        ],
        [
            Paragraph("Maps & Routing", table_cell_bold),
            Paragraph("Leaflet.js, React-Leaflet, OpenStreetMap, Geoapify API", table_cell),
            Paragraph("Zero-cost mapping with corridor routing & vehicle heading markers.", table_cell),
        ],
        [
            Paragraph("Backend API", table_cell_bold),
            Paragraph("Node.js, Express.js, TypeScript, Zod", table_cell),
            Paragraph("High-throughput event-driven REST API with schema validation.", table_cell),
        ],
        [
            Paragraph("Real-Time Telemetry", table_cell_bold),
            Paragraph("Socket.io (WebSockets)", table_cell),
            Paragraph("Room-gated live GPS streaming and in-ride chat (<100ms latency).", table_cell),
        ],
        [
            Paragraph("Database & Cache", table_cell_bold),
            Paragraph("MongoDB, Mongoose ODM, 2dsphere", table_cell),
            Paragraph("Document store with multi-document ACID transactions & spatial index.", table_cell),
        ],
        [
            Paragraph("Cryptography", table_cell_bold),
            Paragraph("HMAC-SHA256, AES-256-GCM, Bcrypt, timingSafeEqual", table_cell),
            Paragraph("Zero-plaintext OTP storage, salted auth, and timing attack defense.", table_cell),
        ],
    ]
    stack_table = Table(stack_data, colWidths=[90, 195, 230])
    stack_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#064e3b')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#f8fafc')]),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 7),
        ('RIGHTPADDING', (0,0), (-1,-1), 7),
    ]))
    story.append(stack_table)

    story.append(PageBreak())

    # 7. Section: Viva Cheat Sheet (Q&A)
    story.append(Paragraph("6. Professor Review & Viva Cheat Sheet (Top Q&A)", h1_style))

    qas = [
        ("Q1: Why did you build this when Uber and Rapido already exist?",
         "Commercial platforms are open networks with unknown drivers, dynamic surge pricing, and no affiliation with universities. <b>GreenRide is a closed institutional carpooling network</b>. It restricts participation strictly to verified college students/faculty, eliminates commercial commissions, cuts travel costs by up to 70%, relieves campus parking congestion, and provides the college with quantified ESG carbon offset reports."),

        ("Q2: How do you ensure student safety?",
         "Safety is enforced on 4 distinct layers:<br/>"
         "<b>1) Institutional Verification:</b> Drivers must submit college ID and driving license for Admin approval.<br/>"
         "<b>2) Cryptographic Boarding PIN:</b> 6-digit single-use code prevents wrong passenger boarding.<br/>"
         "<b>3) Live GPS Telemetry:</b> Continuous real-time vehicle tracking visible to the passenger.<br/>"
         "<b>4) Real-Time Emergency SOS:</b> One-tap distress trigger with instant GPS dispatch to Admin Operations Console."),

        ("Q3: What happens if a driver tries to fake a ride to earn reward points?",
         "Rides cannot be completed without OTP boarding verification. The passenger must physically provide their 6-digit code at pickup. Furthermore, our backend tracking engine runs <b>impossible speed and GPS jump checks (>160 km/h)</b> to reject simulated coordinate injections."),

        ("Q4: How did you test and verify system correctness?",
         "We built and verified <b>31 automated regression test suites</b> running against isolated MongoDB replica sets. These cover 100% of our core logic: route corridor matching, OTP cryptographic integrity, race condition concurrency, GPS jump protection, and emergency SOS lifecycles."),

        ("Q5: Where are the architecture diagrams?",
         "We authored an <b>8-tab comprehensive architectural model</b> in <code>Flowcharts/GreenRide_AI_Architecture_and_Diagrams.drawio</code>, covering Use Case, DFD Levels 0–2, Class Diagrams, Sequence Diagrams, and Entity-Relationship (ER) schemas.")
    ]

    for q, a in qas:
        qa_data = [
            [Paragraph(f"<b>{q}</b>", table_cell_bold)],
            [Paragraph(a, table_cell)]
        ]
        qa_table = Table(qa_data, colWidths=[515])
        qa_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#f1f5f9')),
            ('BACKGROUND', (0,1), (-1,1), colors.white),
            ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
            ('LINELEFT', (0,0), (-1,-1), 3, colors.HexColor('#059669')),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(qa_table)
        story.append(Spacer(1, 5))

    story.append(Spacer(1, 6))

    # 8. Section: 2-Minute Demo Strategy
    story.append(Paragraph("7. Recommended 2-Minute Live Demo Flow", h1_style))

    demo_steps = [
        ("Step 1: Open Two Windows", "Open one window as the <b>Driver</b> and another as the <b>Student Passenger</b>."),
        ("Step 2: Publish & Search Ride", "As Driver, publish a ride from <i>Bapunagar to LJ Campus</i>. As Student, search for <i>Bapunagar</i> and show how corridor matching discovers it instantly."),
        ("Step 3: Request & Board with PIN", "Student requests seat; Driver accepts. Show student's <b>6-digit Boarding PIN</b>, enter it on Driver manifest to transition ride to <i>ONGOING</i>."),
        ("Step 4: Live Map & Admin Dashboard", "Show vehicle marker moving live on Leaflet map. Switch to <b>Admin Dashboard</b> to show carbon savings (CO₂ kg saved) and active safety monitoring.")
    ]

    demo_table_data = []
    for step_title, step_desc in demo_steps:
        demo_table_data.append([
            Paragraph(f"<b>{step_title}</b>", table_cell_bold),
            Paragraph(step_desc, table_cell)
        ])
    demo_table = Table(demo_table_data, colWidths=[140, 375])
    demo_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (0,-1), colors.HexColor('#fff7ed')),
        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#fed7aa')),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor('#fed7aa')),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(demo_table)

    # Build the document
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF successfully built: {filename}")

if __name__ == '__main__':
    build_pdf()
