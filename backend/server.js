import 'dotenv/config'; // Lê o .env
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const fastify = Fastify({ logger: true });

// Registar o CORS para o browser não bloquear o pedido
await fastify.register(cors, {
  origin: '*',
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
});

fastify.get('/ping', async () => ({ message: 'SafeBand API online!' }));

// --- ROTA DE REGISTO (APP) ---
fastify.post('/api/register', async (request, reply) => {
  console.log("📥 Recebi um pedido de registo/onboarding:", request.body); 
  const { email, password, name, bloodType, allergies } = request.body;
  
  try {
    // Usamos o upsert: se o email já existir, ele atualiza a ficha. Se não, cria conta nova.
    const user = await prisma.user.upsert({
      where: { email: email },
      update: { name, bloodType, allergies },
      create: { email, password, name, bloodType, allergies }
    });
    return user;
  } catch (err) {
    console.log("❌ ERRO NO REGISTO:", err);
    return reply.status(500).send({ error: "Erro ao guardar utilizador" });
  }
});

// --- ROTA DA PULSEIRA (LORA) ---
fastify.post('/api/sos', async (request, reply) => {
  console.log("📥 Pedido recebido no servidor:", request.body);

  // 1. Extração logo no topo! O 'action' fica undefined se não vier, e está tudo bem.
  const { deviceId, zone, info, action, rssiP, rssiE, rssiC } = request.body;
  
  if (!deviceId) {
    return reply.status(400).send({ error: "Falta o ID do dispositivo" });
  }
  
  try {
    // 2. VERIFICAR SE É UM CANCELAMENTO DO UTILIZADOR
    if (action === 'CANCEL' || zone === 'CANCEL' || info === 'CANCEL') {
      console.log(`🛑 RECEBIDO CANCELAMENTO DA PULSEIRA: ${deviceId}`);
      
      const wristband = await prisma.wristband.findUnique({ where: { deviceId } });
      if (wristband) {
        // Encontra os alertas ativos deste utilizador e marca-os como resolvidas
        await prisma.sosAlert.updateMany({
          where: { userId: wristband.userId, resolved: false },
          data: { resolved: true }
        });
      }
      return { success: true, message: "Alarme cancelado com sucesso" };
    }

    // 3. SE NÃO FOR CANCELAMENTO, É UM SOS NORMAL
    if (!zone) {
      return reply.status(400).send({ error: "Falta a zona para o SOS" });
    }

    // Tentar encontrar a pulseira
    let wristband = await prisma.wristband.findUnique({
      where: { deviceId: deviceId }
    });

    // Criar perfil de emergência provisório se a pulseira for nova
    if (!wristband) {
      console.log(`🚨 SOS DE PULSEIRA NOVA (${deviceId}). A procurar ou criar perfil de emergência...`);
      const emailEmergencia = `emergencia_${deviceId}@safeband.pt`;

      const userEmergencia = await prisma.user.upsert({
        where: { email: emailEmergencia },
        update: {},
        create: { 
          email: emailEmergencia,
          password: "temp",
          name: `Utilizador_${deviceId}`
        }
      });

      wristband = await prisma.wristband.upsert({
        where: { deviceId: deviceId },
        update: { userId: userEmergencia.id },
        create: { 
          deviceId: deviceId, 
          userId: userEmergencia.id, 
          battery: 100 
        }
      });
    }

    // Formatar os detalhes com as potências LoRa
    const p = rssiP !== undefined ? rssiP : "N/A";
    const e = rssiE !== undefined ? rssiE : "N/A";
    const c = rssiC !== undefined ? rssiC : "N/A";
    const detalhesFormatados = `${info || 'Acionado via Hardware'} | Potências -> P: ${p}dBm | E: ${e}dBm | C: ${c}dBm`;

    // Gravar o alerta na base de dados
    const alert = await prisma.sosAlert.create({
      data: { 
        userId: wristband.userId,
        zone: zone,
        info: detalhesFormatados
      }
    });
    
    console.log("🚨 SOS SALVO COM SUCESSO:", alert);
    return { success: true };

  } catch (err) {
    console.log("❌ ERRO GRAVE:", err);
    return reply.status(500).send({ error: "Erro interno" });
  }
});
// --- ROTA DE EMPARELHAMENTO (BLUETOOTH) ---
fastify.post('/api/pair', async (request, reply) => {
  console.log("🔗 Pedido de emparelhamento recebido:", request.body);
  const { email, deviceId } = request.body;
  
  if (!email || !deviceId) {
    return reply.status(400).send({ error: "Faltam dados para emparelhar." });
  }

  try {
    // 1. Encontrar o utilizador pelo email que está na App
    const user = await prisma.user.findUnique({ where: { email: email } });
    
    if (!user) {
      return reply.status(404).send({ error: "Utilizador não encontrado na Base de Dados." });
    }

    // 2. Ligar a Pulseira a este Utilizador (Upsert: se não existir, cria; se existir, atualiza o dono)
    const wristband = await prisma.wristband.upsert({
      where: { deviceId: deviceId },
      update: { userId: user.id },
      create: { 
        deviceId: deviceId, 
        userId: user.id, 
        battery: 100 
      }
    });

    console.log(`✅ SUCESSO: A pulseira ${deviceId} foi associada ao utilizador ${user.name}`);
    return { success: true, wristband };
  } catch (err) {
    console.log("❌ ERRO NO EMPARELHAMENTO:", err);
    return reply.status(500).send({ error: "Erro ao ligar pulseira." });
  }
});

/**
 * ─────────────────────────────────────────────────────────────
 *  ADICIONAR ESTAS ROTAS AO server.js EXISTENTE
 *  (antes da linha: await fastify.listen(...))
 * ─────────────────────────────────────────────────────────────
 */

// --- ROTA DO DASHBOARD: Todos os alertas (histórico completo) ---
fastify.get('/api/alerts/all', async (request, reply) => {
  try {
    const alerts = await prisma.sosAlert.findMany({
      include: {
        user: {
          include: { wristband: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    return alerts;
  } catch (err) {
    console.log('❌ ERRO ao buscar alertas:', err);
    return reply.status(500).send({ error: 'Erro ao buscar alertas' });
  }
});

// --- ROTA DO DASHBOARD: Alertas ativos (não resolvidos) ---
fastify.get('/api/alerts/active', async (request, reply) => {
  try {
    const alerts = await prisma.sosAlert.findMany({
      where: { resolved: false },
      include: {
        user: {
          include: { wristband: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    return alerts;
  } catch (err) {
    return reply.status(500).send({ error: 'Erro ao buscar alertas ativos' });
  }
});

// --- ROTA DO DASHBOARD: Marcar alerta como resolvido ---
fastify.patch('/api/alerts/:id/resolve', async (request, reply) => {
  const { id } = request.params;
  console.log(`✅ A resolver alerta ID: ${id}`);
  try {
    const alert = await prisma.sosAlert.update({
      where: { id: parseInt(id) },
      data: { resolved: true }
    });
    return alert;
  } catch (err) {
    console.log('❌ ERRO ao resolver alerta:', err);
    return reply.status(500).send({ error: 'Erro ao resolver alerta' });
  }
});

// --- ARRANCAR O SERVIDOR ---
try {
  await fastify.listen({ port: 3000, host: '0.0.0.0' });
  console.log('🚀 Servidor a correr em http://0.0.0.0:3000');
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}