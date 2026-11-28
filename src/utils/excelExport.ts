import type { Investment } from '../types';

export const exportWealthReportToExcel = (investments: Investment[], portfolioName: string = 'Wealth_Report') => {
  if (!investments || investments.length === 0) {
    alert('No investments available to export.');
    return;
  }

  // Headers capturing all investment details
  const headers = [
    'Asset Name',
    'Asset Type',
    'Region',
    'Currency',
    'Amount Invested',
    'Current Value',
    'Institution',
    'Units',
    'Avg Purchase Price',
    'Ticker Symbol',
    'AMFI Scheme Code',
    'FD Interest Rate (%)',
    'FD Interest Type',
    'FD Compounding Frequency',
    'Start Date (YYYY-MM-DD)',
    'Maturity Date (YYYY-MM-DD)',
    'SIP Active (true/false)',
    'SIP Amount',
    'SIP Frequency',
    'SIP Execution Day',
    'Insurance Policy Type',
    'Insurance Sum Assured',
    'Insurance Premium Amount',
    'Insurance Premium Frequency',
    'Insurance Premium Due Date',
    'Insurance Policy Number',
    'Notes'
  ];

  const escapeXml = (str: any): string => {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  };

  const xmlRows = investments.map(inv => {
    const cells = [
      escapeXml(inv.name || ''),
      escapeXml(inv.type || ''),
      escapeXml(inv.region || ''),
      escapeXml(inv.currency || ''),
      inv.amountInvested !== undefined ? inv.amountInvested : '',
      inv.currentValue !== undefined ? inv.currentValue : '',
      escapeXml(inv.institution || ''),
      inv.units !== undefined ? inv.units : '',
      inv.purchasePrice !== undefined ? inv.purchasePrice : '',
      escapeXml(inv.ticker || ''),
      inv.schemeCode !== undefined ? inv.schemeCode : '',
      inv.interestRate !== undefined ? inv.interestRate : '',
      escapeXml(inv.interestType || ''),
      escapeXml(inv.compoundingFrequency || ''),
      escapeXml(inv.startDate || ''),
      escapeXml(inv.maturityDate || ''),
      inv.isSipActive !== undefined ? (inv.isSipActive ? 'true' : 'false') : '',
      inv.sipAmount !== undefined ? inv.sipAmount : '',
      escapeXml(inv.sipFrequency || ''),
      inv.sipDay !== undefined ? inv.sipDay : '',
      escapeXml(inv.policyType || ''),
      inv.sumAssured !== undefined ? inv.sumAssured : '',
      inv.premiumAmount !== undefined ? inv.premiumAmount : '',
      escapeXml(inv.premiumFrequency || ''),
      escapeXml(inv.premiumDueDate || ''),
      escapeXml(inv.policyNumber || ''),
      escapeXml(inv.notes || '')
    ];

    const cellXml = cells.map(val => {
      if (typeof val === 'number') {
        return `<Cell><Data ss:Type="Number">${val}</Data></Cell>`;
      }
      return `<Cell><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`;
    }).join('');

    return `<Row>${cellXml}</Row>`;
  }).join('');

  const headerXml = `<Row ss:StyleID="HeaderStyle">${headers.map(h => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;

  const xmlTemplate = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#000000"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>
  <Style ss:ID="HeaderStyle">
   <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#0D9488" ss:Pattern="Solid"/>
   <Alignment ss:Vertical="Center" ss:Horizontal="Center"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Wealth Report">
  <Table ss:DefaultColumnWidth="140">
   ${headerXml}
   ${xmlRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xmlTemplate], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = portfolioName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'Wealth_Report';
  const today = new Date().toISOString().split('T')[0];
  a.href = url;
  a.download = `${safeName}_Wealth_Report_${today}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
