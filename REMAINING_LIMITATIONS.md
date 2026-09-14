# GREENRIDE.AI — REMAINING SYSTEM LIMITATIONS & DEPLOYMENT NOTES
*Document Version: 2.0.0 | Date: September 2026*

---

## 1. Overview

While GreenRide.AI is a fully working local MVP with 240 passing tests and real backend data connections, the following external-config and environment limitations remain expected for local MVP deployment:

---

## 2. Environment & Infrastructure Dependencies

1. **Third-Party External Services (Production SMS / Email Providers)**:
   - **Twilio SMS / SMTP Server**: In local development, email OTPs are logged to backend logs (`logger.info`) when real SMTP credentials (`SMTP_HOST`, `SMTP_USER`) are omitted in `.env`.
   - **Cloudinary Storage**: OCR document uploads fall back to local disk storage if Cloudinary credentials are omitted.

2. **MongoDB Replica Set vs Standalone Deployment**:
   - Multi-document ACID transactions (`startTransaction()`) automatically execute when running on a MongoDB Replica Set (e.g. Atlas or local `--replSet`).
   - On standalone non-replica MongoDB instances, the backend service layer gracefully detects missing transaction support and falls back to atomic non-transactional database operations without error.

3. **Geospatial Map Data**:
   - Map rendering uses free OpenStreetMap tile layers via Leaflet. No paid Google Maps or Mapbox API keys are required.
   - Distance calculation uses Haversine geodesic routing calculations. Road network routing (e.g. OSRM or Google Distance Matrix) can be connected via API configuration.

---

## 3. Recommended Production Roadmap

1. Configure production SMTP credentials in `backend/.env`.
2. Deploy MongoDB as a 3-node Replica Set for multi-document ACID transactions.
3. Configure Cloudinary API keys for cloud document storage.
