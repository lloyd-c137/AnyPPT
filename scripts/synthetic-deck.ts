export function syntheticDeck() {
 const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count 3 /Kids [3 0 R 5 0 R 7 0 R] >>"];
 for (const title of ["A - Seed library overview", "B - Seed lending workflow", "C - Operations and next steps"]) {
  const content = `BT /F1 32 Tf 70 370 Td (${title}) Tj ET`;
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1280 720] /Resources << /Font << /F1 9 0 R >> >> /Contents ${objects.length + 2} 0 R >>`, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
 }
 objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
 let data = "%PDF-1.4\n"; const offsets = [0];
 objects.forEach((object, i) => { offsets.push(Buffer.byteLength(data)); data += `${i+1} 0 obj\n${object}\nendobj\n`; });
 const xref = Buffer.byteLength(data);
 data += `xref\n0 ${objects.length+1}\n0000000000 65535 f \n` + offsets.slice(1).map((offset) => `${String(offset).padStart(10,"0")} 00000 n \n`).join("") + `trailer << /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
 return Buffer.from(data);
}
