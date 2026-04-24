// index.js
const express = require('express');
const bodyParser = require('body-parser');  
const axios = require('axios');

const app = express();

// Capturar el body tal cual (SNS puede enviar distintos Content-Type).
app.use(bodyParser.raw({ type: '*/*', limit: '2mb' }));

app.get('/health', (_req, res) => res.status(200).send('OK'));

app.post('/sns-webhook', async (req, res) => {
  try {
    const targetUrl =
    // Preproduccion  
    //'https://recaudo-ms-files.epayco.io/auto-processing-invoices';
    // Green
    'https://recaudo-ms-files-green.epayco.co/auto-processing-invoices'
     // 'https://eks-rest-recaudo-service.epayco.io/api/recaudo/proyecto/start-auto-processing'

    const rawBuf = req.body;
    if (!rawBuf || !Buffer.isBuffer(rawBuf) || rawBuf.length === 0) {
      return res.status(400).send('Empty body');
    }
    const raw = rawBuf.toString('utf8');

    // SNS siempre envía un sobre JSON con un campo "Type".
    let snsMessage;
    try {
      snsMessage = JSON.parse(raw);
    } catch (parseError) {
      console.error('Body no es JSON válido:', parseError.message);
      return res.status(400).send('Invalid SNS JSON body');
    }

    // Primer mensaje para activar el webhook SNS.
    if (snsMessage.Type === 'SubscriptionConfirmation') {
      const subscribeUrl = snsMessage.SubscribeURL;

      if (!subscribeUrl) {
        console.error('SubscriptionConfirmation sin SubscribeURL');
        return res.status(400).send('Missing SubscribeURL in confirmation');
      }

      // Intentamos confirmar automáticamente la suscripción.
      try {
        await axios.get(subscribeUrl, { timeout: 15000 });
        console.log('Suscripción SNS confirmada automáticamente');
      } catch (confirmError) {
        console.error(
          'No se pudo confirmar automáticamente la suscripción:',
          confirmError.message
        );
      }

      return res.status(200).json({
        message: 'SubscriptionConfirmation recibido',
        subscribeUrl,
      });
    }

    // Reenvío normal para Notification u otros tipos.
    const payloadToSend = snsMessage;

    const response = await axios.post(targetUrl, payloadToSend, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 15000
    });

    console.log("servicio ms-files: ", targetUrl);
    console.log("payload enviado:", payloadToSend);
    console.log("respuesta del ms-files:", response.data);

    res.status(200).send('OK');
  } catch (error) {
    console.error('Error reenviando a ms-files:', error.message);
    if (error.response) {
      console.error('ms-files status:', error.response.status);
    }
    res.status(500).send('Error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Webhook SNS escuchando en puerto ${PORT}`);
});