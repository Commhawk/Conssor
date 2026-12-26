import base64
import mimetypes
import os
import html as html_lib
from django.conf import settings
from datetime import datetime

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit

from reportlab.lib.pagesizes import letter
from reportlab.lib.colors import HexColor, black, darkgray, slategray
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit, ImageReader
from reportlab.platypus import Paragraph

def generate_quote_pdf(quote):
    """
    Generates a valid PDF for the engagement quote using reportlab with CONSSOR branding
    and structured as a letter from the consultant to the client.
    """
    directory = os.path.join(settings.MEDIA_ROOT, 'quotes')
    if not os.path.exists(directory):
        os.makedirs(directory)
        
    filename = f"quote_{quote.id}.pdf"
    filepath = os.path.join(directory, filename)
    
    c = canvas.Canvas(filepath, pagesize=letter)
    width, height = letter
    
    # --- CONSSOR HEADER BRANDING ---
    c.setFillColor(HexColor("#112A42"))
    c.rect(0, height - 80, width, 80, stroke=0, fill=1)
    
    c.setFillColor(HexColor("#2563EB")) # Primary blue
    c.setFont("Helvetica-Bold", 28)
    c.drawString(50, height - 55, "CONSSOR")
    c.setFont("Helvetica", 10)
    c.setFillColor(HexColor("#94A3B8"))
    c.drawString(220, height - 52, "STRATEGIC ADVISORY NETWORK")
    
    # --- LETTER DETAILS ---
    y = height - 120
    c.setFillColor(black)
    
    consultant_name = quote.engagement.consultant.full_name if quote.engagement.consultant else "Expert Consultant"
    client_name = quote.engagement.client.contact_name if quote.engagement.client else "Valued Client"
    client_org = quote.engagement.client.organization_name if quote.engagement.client else ""
    
    c.setFont("Helvetica", 11)
    c.drawString(50, y, f"Date: {datetime.now().strftime('%B %d, %Y')}")
    y -= 30
    
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, f"To: {client_name}")
    if client_org:
        y -= 15
        c.setFont("Helvetica", 11)
        c.drawString(50, y, f"    {client_org}")
    
    y -= 30
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, f"From: {consultant_name}")
    y -= 15
    c.setFont("Helvetica", 11)
    c.setFillColor(slategray)
    c.drawString(50, y, "      via Conssor AI Mediator")
    c.setFillColor(black)
    
    y -= 40
    
    # --- TITLE ---
    c.setFont("Helvetica-Bold", 16)
    c.setFillColor(HexColor("#1E3A8A"))
    c.drawString(50, y, f"Subject: Statement of Work - {quote.project_name}")
    c.setFillColor(black)
    y -= 25
    
    c.setLineWidth(0.5)
    c.setStrokeColor(darkgray)
    c.line(50, y, width - 50, y)
    y -= 30
    
    def draw_text_block(title, text, indent=0):
        nonlocal y
        if not text: return
        
        # New page if needed
        if y < 100:
            c.showPage()
            y = height - 80
            
        c.setFont("Helvetica-Bold", 12)
        c.setFillColor(HexColor("#112A42"))
        c.drawString(50 + indent, y, title)
        y -= 20
        c.setFont("Helvetica", 10)
        c.setFillColor(black)
        
        lines = simpleSplit(text, "Helvetica", 10, width - 100 - indent)
        for line in lines:
            c.drawString(50 + indent, y, line)
            y -= 15
            if y < 50:
                c.showPage()
                y = height - 80
                c.setFont("Helvetica", 10)
        y -= 20

    # --- BODY ---
    draw_text_block("1. Minimum Viable Product (MVP) Scope:", quote.mvp_description)
    draw_text_block("2. Deliverables & Pointers:", quote.pointers)
    draw_text_block("3. Timeline Estimate:", f"Approximately {quote.timeline_weeks} weeks")
    
    y -= 10
    c.setFont("Helvetica-Bold", 14)
    c.setFillColor(HexColor("#2563EB"))
    c.drawString(50, y, f"Total Engagement Fee: ${quote.final_price:,.2f} USD")
    c.setFillColor(black)
    y -= 30
    
    c.line(50, y, width - 50, y)
    y -= 30
    
    draw_text_block("Terms and Conditions:", quote.terms_and_conditions)
    
    # --- FOOTER ---
    y -= 30
    c.setFont("Helvetica", 11)
    c.drawString(50, y, "Sincerely,")
    y -= 40
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, consultant_name)
    y -= 15
    c.setFont("Helvetica", 10)
    c.setFillColor(slategray)
    c.drawString(50, y, "Consultant, Conssor Advisory Network")
    
    c.save()
    
    return f"/media/quotes/{filename}"

def sign_quote_pdf(quote, client):
    """
    Stamps the accepted quote with the client's uploaded signature image
    (falls back to a text signature if none is on file).
    """
    directory = os.path.join(settings.MEDIA_ROOT, 'quotes')
    if not os.path.exists(directory):
        os.makedirs(directory)

    filename = f"signed_quote_{quote.id}.pdf"
    filepath = os.path.join(directory, filename)
    c = canvas.Canvas(filepath, pagesize=letter)
    width, height = letter

    c.setFillColor(HexColor("#112A42"))
    c.rect(0, height - 80, width, 80, stroke=0, fill=1)
    c.setFillColor(HexColor("#2563EB"))
    c.setFont("Helvetica-Bold", 28)
    c.drawString(50, height - 55, "CONSSOR")
    c.setFont("Helvetica", 10)
    c.setFillColor(HexColor("#94A3B8"))
    c.drawString(220, height - 52, "STRATEGIC ADVISORY NETWORK")

    y = height - 140
    c.setFillColor(black)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, f"Signed Statement of Work - {quote.project_name}")
    y -= 30
    c.setFont("Helvetica", 11)
    c.drawString(50, y, f"Total Engagement Fee: ${quote.final_price:,.2f} USD")
    y -= 20
    c.drawString(50, y, f"Status: ACCEPTED & SIGNED on {datetime.now().strftime('%B %d, %Y')}")
    y -= 70

    c.setFont("Helvetica-Bold", 11)
    c.drawString(50, y, "Client Signature:")
    y -= 10

    signed = False
    if client and client.signature_image:
        try:
            c.drawImage(ImageReader(client.signature_image.path), 50, y - 60, width=180, height=60, preserveAspectRatio=True, mask='auto')
            signed = True
        except Exception:
            signed = False

    if not signed:
        c.setFont("Helvetica-Oblique", 14)
        c.drawString(50, y - 35, f"/s/ {client.contact_name if client else 'Client'}")

    c.save()

    return f"/media/quotes/{filename}"


NOC_BASE_TEMPLATE = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Non-Objection Certificate</title>
<style>
  body {{ font-family: Georgia, 'Times New Roman', serif; background:#f4f6f8; color:#1a1a1a; margin:0; padding:40px; }}
  .sheet {{ max-width: 800px; margin: 0 auto; background:#fff; padding:60px 70px; box-shadow:0 0 20px rgba(0,0,0,0.08); }}
  .header {{ text-align:center; border-bottom:3px solid #112A42; padding-bottom:20px; margin-bottom:30px; }}
  .header h1 {{ margin:0; color:#112A42; letter-spacing:2px; font-size:22px; }}
  .header p {{ margin:4px 0 0; color:#94A3B8; letter-spacing:3px; font-size:11px; text-transform:uppercase; }}
  h2 {{ font-size:16px; color:#112A42; text-transform:uppercase; letter-spacing:1px; border-left:4px solid #2563EB; padding-left:10px; margin-top:30px; }}
  .meta td {{ padding:4px 10px 4px 0; font-size:13px; vertical-align:top; }}
  .meta td.label {{ color:#666; width:180px; }}
  .clause {{ white-space:pre-wrap; line-height:1.6; font-size:14px; background:#fafafa; border:1px solid #e5e5e5; padding:20px; border-radius:4px; }}
  .signatures {{ display:flex; justify-content:space-between; margin-top:60px; gap:40px; }}
  .sig-block {{ flex:1; text-align:center; }}
  .sig-block img {{ max-height:70px; max-width:220px; display:block; margin:0 auto 10px; }}
  .sig-line {{ border-top:1px solid #333; margin-top:50px; padding-top:8px; font-size:12px; }}
  .status {{ display:inline-block; padding:4px 12px; border-radius:3px; font-size:11px; letter-spacing:1px; text-transform:uppercase; font-weight:bold; }}
  .status.signed {{ background:#dcfce7; color:#166534; }}
  .status.pending {{ background:#fef3c7; color:#92400e; }}
  footer {{ margin-top:50px; font-size:10px; color:#999; text-align:center; }}
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <h1>CONSSOR</h1>
      <p>Strategic Advisory Network</p>
    </div>

    <h2>Non-Objection Certificate</h2>
    <table class="meta">
      <tr><td class="label">Engagement</td><td>{title}</td></tr>
      <tr><td class="label">Client</td><td>{client_name}</td></tr>
      <tr><td class="label">Consultant</td><td>{consultant_name}</td></tr>
      <tr><td class="label">Date Issued</td><td>{date}</td></tr>
      <tr><td class="label">Status</td><td><span class="status {status_cls}">{status_label}</span></td></tr>
    </table>

    <p style="line-height:1.6; font-size:14px; margin-top:20px;">
      This Non-Objection Certificate ("NOC") is issued in connection with the above-referenced engagement
      facilitated through the Conssor Strategic Advisory Network. By the signatures affixed below, both the
      Client and the Consultant confirm they have no objection to the terms, custom clauses, and conditions
      set out herein, and that this engagement may proceed on that basis.
    </p>

    <h2>Custom Clauses</h2>
    <div class="clause">{clauses}</div>

    <div class="signatures">
      <div class="sig-block">
        {client_sig_html}
        <div class="sig-line">Client Signature<br>{client_name}</div>
      </div>
      <div class="sig-block">
        {consultant_sig_html}
        <div class="sig-line">Consultant Signature<br>{consultant_name}</div>
      </div>
    </div>

    <footer>Generated by the Conssor AI Mediator &middot; Engagement ID {engagement_id}</footer>
  </div>
</body>
</html>
"""


def _signature_html(file_field, placeholder):
    if file_field:
        try:
            # Embedded, so the certificate does not depend on a file link that expires
            mime = mimetypes.guess_type(file_field.name)[0] or 'image/png'
            with file_field.open('rb') as f:
                data = base64.b64encode(f.read()).decode()
            return f'<img src="data:{html_lib.escape(mime)};base64,{data}" alt="signature">'
        except Exception:
            pass
    return (
        f'<div style="height:70px;display:flex;align-items:center;justify-content:center;'
        f'color:#bbb;font-size:11px;text-transform:uppercase;letter-spacing:1px;">{placeholder}</div>'
    )


def generate_noc_document(engagement):
    """
    Renders the Non-Objection Certificate as a self-contained HTML document:
    the common NOC template + the client's custom clause paragraph + both
    parties' signature images (falls back to a placeholder if a signature
    hasn't been uploaded yet).
    """
    directory = os.path.join(settings.MEDIA_ROOT, 'noc')
    if not os.path.exists(directory):
        os.makedirs(directory)

    filename = f"noc_{engagement.id}.html"
    filepath = os.path.join(directory, filename)

    client = engagement.client
    consultant = engagement.consultant
    is_signed = engagement.noc_status == 'signed'

    document_html = NOC_BASE_TEMPLATE.format(
        title=html_lib.escape(engagement.title or ""),
        client_name=html_lib.escape(client.contact_name if client else "Client"),
        consultant_name=html_lib.escape(consultant.full_name if consultant else "Consultant"),
        date=datetime.now().strftime('%B %d, %Y'),
        status_cls='signed' if is_signed else 'pending',
        status_label='Signed' if is_signed else 'Pending Consultant Review',
        clauses=html_lib.escape((engagement.noc_clauses or '').strip() or 'No additional clauses specified.'),
        client_sig_html=_signature_html(client.signature_image if client else None, 'Signature Pending'),
        consultant_sig_html=_signature_html(consultant.signature_image if consultant else None, 'Signature Pending'),
        engagement_id=str(engagement.id),
    )

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(document_html)

    return f"/media/noc/{filename}"
