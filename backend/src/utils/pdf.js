const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { query } = require('../db');
const { generateReference } = require('./helpers');

const COMPANY_INFO = {
  name: 'Med-Connect Pharmacy',
  address: 'Addis Ababa, Ethiopia',
  phone: '+251-911-123-456',
  email: 'support@med-connect.et',
  tin: 'ET123456789',
};

const generateInvoicePDF = async (paymentId) => {
  // Get payment details with related data
  const paymentResult = await query(`
    SELECT
      p.*,
      u.first_name, u.last_name, u.email, u.phone,
      r.reservation_number, r.created_at as reservation_date,
      a.appointment_number, a.created_at as appointment_date,
      ph.name as pharmacy_name, ph.phone as pharmacy_phone,
      l.address as pharmacy_address, l.city as pharmacy_city
    FROM payments p
    JOIN users u ON p.user_id = u.id
    LEFT JOIN reservations r ON p.reservation_id = r.id
    LEFT JOIN appointments a ON p.appointment_id = a.id
    LEFT JOIN pharmacies ph ON r.pharmacy_id = ph.id
    LEFT JOIN locations l ON ph.location_id = l.id
    WHERE p.id = $1 AND p.status = 'completed'
  `, [paymentId]);

  if (!paymentResult.rows[0]) {
    throw new Error('Payment not found or not completed');
  }

  const payment = paymentResult.rows[0];
  const invoiceNumber = generateReference('INV');

  // Create PDF document
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: {
      Title: `Invoice ${invoiceNumber}`,
      Author: 'Med-Connect',
      Subject: 'Payment Invoice',
    }
  });

  const buffers = [];
  doc.on('data', buffers.push.bind(buffers));
  doc.on('end', () => {});

  // Header
  doc.fontSize(20).font('Helvetica-Bold').text('INVOICE', { align: 'center' });
  doc.moveDown();

  // Company info
  doc.fontSize(12).font('Helvetica-Bold').text(COMPANY_INFO.name);
  doc.fontSize(10).font('Helvetica');
  doc.text(COMPANY_INFO.address);
  doc.text(`Phone: ${COMPANY_INFO.phone}`);
  doc.text(`Email: ${COMPANY_INFO.email}`);
  doc.text(`TIN: ${COMPANY_INFO.tin}`);
  doc.moveDown();

  // Invoice details
  doc.fontSize(12).font('Helvetica-Bold').text(`Invoice Number: ${invoiceNumber}`);
  doc.fontSize(10).font('Helvetica');
  doc.text(`Date: ${new Date().toLocaleDateString()}`);
  doc.text(`Payment Reference: ${payment.payment_reference}`);
  doc.moveDown();

  // Customer info
  doc.fontSize(12).font('Helvetica-Bold').text('Bill To:');
  doc.fontSize(10).font('Helvetica');
  doc.text(`${payment.first_name} ${payment.last_name}`);
  if (payment.email) doc.text(`Email: ${payment.email}`);
  if (payment.phone) doc.text(`Phone: ${payment.phone}`);
  doc.moveDown();

  // Service details
  doc.fontSize(12).font('Helvetica-Bold').text('Service Details:');
  doc.fontSize(10).font('Helvetica');

  if (payment.reservation_number) {
    doc.text(`Reservation: ${payment.reservation_number}`);
    doc.text(`Pharmacy: ${payment.pharmacy_name || 'N/A'}`);
    doc.text(`Date: ${new Date(payment.reservation_date).toLocaleDateString()}`);
  } else if (payment.appointment_number) {
    doc.text(`Appointment: ${payment.appointment_number}`);
    doc.text(`Date: ${new Date(payment.appointment_date).toLocaleDateString()}`);
  }

  doc.moveDown();

  // Payment table
  const tableTop = doc.y;
  const tableLeft = 50;
  const colWidth = 120;

  // Table headers
  doc.fontSize(10).font('Helvetica-Bold');
  doc.text('Description', tableLeft, tableTop);
  doc.text('Amount', tableLeft + colWidth * 2, tableTop);
  doc.text('Currency', tableLeft + colWidth * 3, tableTop);

  // Table line
  doc.moveTo(tableLeft, doc.y + 5).lineTo(tableLeft + colWidth * 4, doc.y + 5).stroke();

  // Table content
  doc.font('Helvetica').moveDown(0.5);
  const contentTop = doc.y;

  let description = '';
  if (payment.reservation_number) {
    description = `Medicine Reservation - ${payment.reservation_number}`;
  } else if (payment.appointment_number) {
    description = `Doctor Appointment - ${payment.appointment_number}`;
  } else {
    description = 'Medical Service Payment';
  }

  doc.text(description, tableLeft, contentTop);
  doc.text(payment.amount.toString(), tableLeft + colWidth * 2, contentTop);
  doc.text(payment.currency, tableLeft + colWidth * 3, contentTop);

  // Total
  doc.moveDown(2);
  doc.font('Helvetica-Bold');
  doc.text(`Total: ${payment.amount} ${payment.currency}`, { align: 'right' });

  // Footer
  doc.moveDown(3);
  doc.fontSize(8).font('Helvetica');
  doc.text('Thank you for choosing Med-Connect!', { align: 'center' });
  doc.text('For any questions, please contact our support team.', { align: 'center' });

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => {
      const pdfBuffer = Buffer.concat(buffers);
      resolve({
        buffer: pdfBuffer,
        filename: `invoice-${invoiceNumber}.pdf`,
        invoiceNumber,
      });
    });

    doc.on('error', reject);
  });
};

const generateReceiptPDF = async (receiptId) => {
  // Get receipt details
  const receiptResult = await query(`
    SELECT
      pr.*,
      p.payment_reference, p.method, p.paid_at,
      u.first_name, u.last_name, u.email,
      r.reservation_number,
      a.appointment_number
    FROM payment_receipts pr
    JOIN payments p ON pr.payment_id = p.id
    JOIN users u ON pr.issued_to_user_id = u.id
    LEFT JOIN reservations r ON p.reservation_id = r.id
    LEFT JOIN appointments a ON p.appointment_id = a.id
    WHERE pr.id = $1
  `, [receiptId]);

  if (!receiptResult.rows[0]) {
    throw new Error('Receipt not found');
  }

  const receipt = receiptResult.rows[0];

  // Create PDF document
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: {
      Title: `Receipt ${receipt.receipt_number}`,
      Author: 'Med-Connect',
      Subject: 'Payment Receipt',
    }
  });

  const buffers = [];
  doc.on('data', buffers.push.bind(buffers));
  doc.on('end', () => {});

  // Header
  doc.fontSize(20).font('Helvetica-Bold').text('PAYMENT RECEIPT', { align: 'center' });
  doc.moveDown();

  // Company info
  doc.fontSize(12).font('Helvetica-Bold').text(COMPANY_INFO.name);
  doc.fontSize(10).font('Helvetica');
  doc.text(COMPANY_INFO.address);
  doc.text(`Phone: ${COMPANY_INFO.phone}`);
  doc.text(`Email: ${COMPANY_INFO.email}`);
  doc.moveDown();

  // Receipt details
  doc.fontSize(12).font('Helvetica-Bold').text(`Receipt Number: ${receipt.receipt_number}`);
  doc.fontSize(10).font('Helvetica');
  doc.text(`Date: ${new Date(receipt.issued_at || new Date()).toLocaleDateString()}`);
  doc.text(`Payment Reference: ${receipt.payment_reference}`);
  doc.text(`Payment Method: ${receipt.method}`);
  doc.moveDown();

  // Customer info
  doc.fontSize(12).font('Helvetica-Bold').text('Received From:');
  doc.fontSize(10).font('Helvetica');
  doc.text(`${receipt.first_name} ${receipt.last_name}`);
  if (receipt.email) doc.text(`Email: ${receipt.email}`);
  doc.moveDown();

  // Amount
  doc.fontSize(14).font('Helvetica-Bold');
  doc.text(`Amount Paid: ${receipt.amount} ${receipt.currency}`, { align: 'center' });
  doc.moveDown();

  // Service details
  doc.fontSize(10).font('Helvetica');
  if (receipt.reservation_number) {
    doc.text(`For Reservation: ${receipt.reservation_number}`);
  } else if (receipt.appointment_number) {
    doc.text(`For Appointment: ${receipt.appointment_number}`);
  }

  // Footer
  doc.moveDown(3);
  doc.fontSize(8).font('Helvetica');
  doc.text('This is a computer-generated receipt.', { align: 'center' });
  doc.text('Thank you for your payment!', { align: 'center' });

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => {
      const pdfBuffer = Buffer.concat(buffers);
      resolve({
        buffer: pdfBuffer,
        filename: `receipt-${receipt.receipt_number}.pdf`,
        receiptNumber: receipt.receipt_number,
      });
    });

    doc.on('error', reject);
  });
};

module.exports = {
  generateInvoicePDF,
  generateReceiptPDF,
};