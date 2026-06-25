const router = require('express').Router();
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Med-Connect API Documentation',
      version: '1.0.0',
      description: 'Complete REST API documentation for Med-Connect healthcare platform',
      contact: {
        name: 'Med-Connect Support',
        email: 'support@med-connect.et',
      },
    },
    servers: [
      {
        url: process.env.API_URL || 'http://localhost:5000/api',
        description: 'API Base URL',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your JWT token',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string' },
            first_name: { type: 'string' },
            last_name: { type: 'string' },
            role: { type: 'string', enum: ['admin', 'doctor', 'pharmacist', 'patient'] },
            status: { type: 'string', enum: ['active', 'inactive', 'suspended', 'pending_verification'] },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Medicine: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            generic_name: { type: 'string' },
            dosage_form: { type: 'string' },
            strength: { type: 'string' },
            requires_prescription: { type: 'boolean' },
            is_active: { type: 'boolean' },
          },
        },
        Prescription: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            prescription_number: { type: 'string' },
            doctor_id: { type: 'string', format: 'uuid' },
            patient_id: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['draft', 'issued', 'sent_to_pharmacy', 'accepted', 'dispensed', 'cancelled'] },
            issued_at: { type: 'string', format: 'date-time' },
            valid_until: { type: 'string', format: 'date-time' },
            qr_code: { type: 'string' },
          },
        },
        Payment: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            payment_reference: { type: 'string' },
            amount: { type: 'number', format: 'decimal' },
            currency: { type: 'string', default: 'ETB' },
            method: { type: 'string', enum: ['chapa', 'telebirr', 'cbe_birr', 'pay_at_pharmacy', 'pay_at_clinic'] },
            status: { type: 'string', enum: ['pending', 'completed', 'failed', 'refunded'] },
            retry_count: { type: 'integer', minimum: 0 },
            paid_at: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            errors: {
              type: 'array',
              items: { type: 'object' },
            },
          },
        },
      },
    },
    security: [
      {
        BearerAuth: [],
      },
    ],
  },
  apis: [
    './src/routes/*.js',
  ],
};

const specs = swaggerJsdoc(options);

router.use('/', swaggerUi.serve);
router.get('/', swaggerUi.setup(specs, { swaggerOptions: { persistAuthorization: true } }));

module.exports = router;