# GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES

**Version**: Local MVP v1.0.0  
**Verification Status**: All P0/P1 core feature workflows operational & verified.

---

## 1. Scope Boundaries (By Design for Local MVP)

1. **Third-Party External Services**:
   - **Payment Gateway**: Fare payments, seat pricing, and Green Points operate via internal database ledger and point reward system without live payment gateway integrations (e.g. Razorpay/Stripe).
   - **SMS / WhatsApp Gateways**: Verification OTP codes and emergency SOS notifications log cleanly to server logs and in-app notification center.
2. **AI & Geospatial Routing Capabilities**:
   - Smart Matching and Route Alignment use exact geometric coordinate math, GeoJSON 2dsphere indexing, and preset corridor distance algorithms rather than heavy neural network models or external paid OSRM API calls.
3. **Driver Document Verification**:
   - OCR extraction (Tesseract.js/pdf-parse) pre-fills registration fields for user convenience. Verification approval remains under Admin control in `/admin/drivers` and `/admin/students`.

---

## 2. Production Deployment Considerations

- Configure production SMTP / SendGrid credentials for live email delivery.
- Set up Cloudinary or S3 bucket storage for persistent document upload hosting.
- Enable HTTPS with SSL termination on reverse proxy (Nginx / Cloudflare).
