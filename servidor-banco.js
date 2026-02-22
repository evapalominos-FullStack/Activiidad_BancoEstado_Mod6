// ============================================
// SERVIDOR BANCOESTADO - GESTIÓN DE CUENTAS
// ============================================
// PASO 1: Importar lo que necesitamos
const http = require('http');
const fs = require('fs').promises;
const fsSync = require('fs');

// PASO 2: Configuración
const PORT = 3000;
const ARCHIVO_CLIENTES = 'clientes.json';

// ============================================
// FUNCIONES AUXILIARES
// ============================================

// Leer clientes del archivo JSON
async function leerClientes() {
    try {
        const contenido = await fs.readFile(ARCHIVO_CLIENTES, 'utf8');
        const datos = JSON.parse(contenido);
        return datos.clientes;
    } catch (error) {
        console.error('Error leyendo clientes:', error);
        return [];
    }
}

// Guardar clientes en el archivo JSON
async function guardarClientes(clientes) {
    try {
        const datos = { clientes: clientes };
        await fs.writeFile(ARCHIVO_CLIENTES, JSON.stringify(datos, null, 2), 'utf8');
        return true;
    } catch (error) {
        console.error('Error guardando clientes:', error);
        return false;
    }
}

// Leer el body de la petición
function leerBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => { resolve(body); });
        req.on('error', error => { reject(error); });
    });
}

// Generar ID único para nuevo cliente
function generarIdCliente(clientes) {
    if (clientes.length === 0) return 1;
    const maxId = Math.max(...clientes.map(c => c.id));
    return maxId + 1;
}

// Generar número de cuenta único
function generarNumeroCuenta(tipo, clientes) {
    let maxNumero = tipo === 'rut' ? 1000 : 2000;
    
    clientes.forEach(cliente => {
        if (tipo === 'rut' && cliente.cuentaRut) {
            const num = parseInt(cliente.cuentaRut.numero);
            if (num > maxNumero) maxNumero = num;
        } else if (tipo === 'ahorro') {
            cliente.cuentasAhorro.forEach(cuenta => {
                const num = parseInt(cuenta.numero);
                if (num > maxNumero) maxNumero = num;
            });
        }
    });
    
    return (maxNumero + 1).toString();
}

// ============================================
// CREAR EL SERVIDOR
// ============================================

const servidor = http.createServer(async (req, res) => {
    
    // Configurar CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    // Manejar OPTIONS
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }
    
    console.log(`📨 ${req.method} ${req.url}`);
    
    // ============================================
    // 1. LISTAR TODOS LOS CLIENTES
    // ============================================
    if (req.method === 'GET' && req.url === '/clientes') {
        try {
            const clientes = await leerClientes();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                cantidad: clientes.length,
                clientes: clientes
            }));
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error al leer clientes' }));
        }
    }
    
    // ============================================
    // 2. LISTAR CLIENTES CON CUENTA RUT
    // ============================================
    else if (req.method === 'GET' && req.url === '/clientes/con-cuenta-rut') {
        try {
            const clientes = await leerClientes();
            const conCuentaRut = clientes.filter(c => c.cuentaRut !== null);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                cantidad: conCuentaRut.length,
                clientes: conCuentaRut
            }));
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // 3. AGREGAR CLIENTE NUEVO + CUENTA RUT
    // ============================================
    else if (req.method === 'POST' && req.url === '/clientes/nuevo-con-rut') {
        try {
            const body = await leerBody(req);
            const datos = JSON.parse(body);
            
            // Validar datos
            if (!datos.nombre || !datos.rut) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Faltan nombre o RUT' }));
                return;
            }
            
            const clientes = await leerClientes();
            
            // Verificar que el RUT no exista
            if (clientes.some(c => c.rut === datos.rut)) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'El RUT ya existe' }));
                return;
            }
            
            // Crear nuevo cliente
            const nuevoCliente = {
                id: generarIdCliente(clientes),
                nombre: datos.nombre,
                rut: datos.rut,
                cuentaRut: {
                    numero: generarNumeroCuenta('rut', clientes),
                    saldo: datos.saldoInicial || 0
                },
                cuentasAhorro: []
            };
            
            clientes.push(nuevoCliente);
            await guardarClientes(clientes);
            
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cliente creado con Cuenta Rut',
                cliente: nuevoCliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error al crear cliente' }));
        }
    }
    
    // ============================================
    // 4. AGREGAR CLIENTE NUEVO + CUENTA AHORRO
    // ============================================
    else if (req.method === 'POST' && req.url === '/clientes/nuevo-con-ahorro') {
        try {
            const body = await leerBody(req);
            const datos = JSON.parse(body);
            
            if (!datos.nombre || !datos.rut) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Faltan nombre o RUT' }));
                return;
            }
            
            const clientes = await leerClientes();
            
            // Verificar que el RUT no exista
            if (clientes.some(c => c.rut === datos.rut)) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'El RUT ya existe' }));
                return;
            }
            
            const nuevoCliente = {
                id: generarIdCliente(clientes),
                nombre: datos.nombre,
                rut: datos.rut,
                cuentaRut: null,
                cuentasAhorro: [{
                    numero: generarNumeroCuenta('ahorro', clientes),
                    saldo: datos.saldoInicial || 0
                }]
            };
            
            clientes.push(nuevoCliente);
            await guardarClientes(clientes);
            
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cliente creado con Cuenta de Ahorro',
                cliente: nuevoCliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error al crear cliente' }));
        }
    }
    
    // ============================================
    // 5. AGREGAR CUENTA RUT A CLIENTE EXISTENTE
    // ============================================
    else if (req.method === 'POST' && req.url === '/clientes/agregar-cuenta-rut') {
        try {
            const body = await leerBody(req);
            const datos = JSON.parse(body);
            
            if (!datos.clienteId) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Falta ID de cliente' }));
                return;
            }
            
            const clientes = await leerClientes();
            const cliente = clientes.find(c => c.id === parseInt(datos.clienteId));
            
            if (!cliente) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cliente no encontrado' }));
                return;
            }
            
            // Verificar que no tenga ya Cuenta Rut
            if (cliente.cuentaRut !== null) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'El cliente ya tiene Cuenta Rut' }));
                return;
            }
            
            // Agregar Cuenta Rut
            cliente.cuentaRut = {
                numero: generarNumeroCuenta('rut', clientes),
                saldo: datos.saldoInicial || 0
            };
            
            await guardarClientes(clientes);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cuenta Rut agregada',
                cliente: cliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // 6. AGREGAR CUENTA AHORRO A CLIENTE EXISTENTE
    // ============================================
    else if (req.method === 'POST' && req.url === '/clientes/agregar-cuenta-ahorro') {
        try {
            const body = await leerBody(req);
            const datos = JSON.parse(body);
            
            if (!datos.clienteId) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Falta ID de cliente' }));
                return;
            }
            
            const clientes = await leerClientes();
            const cliente = clientes.find(c => c.id === parseInt(datos.clienteId));
            
            if (!cliente) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cliente no encontrado' }));
                return;
            }
            
            // Agregar Cuenta de Ahorro
            const nuevaCuenta = {
                numero: generarNumeroCuenta('ahorro', clientes),
                saldo: datos.saldoInicial || 0
            };
            
            cliente.cuentasAhorro.push(nuevaCuenta);
            await guardarClientes(clientes);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cuenta de Ahorro agregada',
                cuenta: nuevaCuenta,
                cliente: cliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // 7. ELIMINAR CLIENTE Y TODAS SUS CUENTAS
    // ============================================
    else if (req.method === 'DELETE' && req.url.startsWith('/clientes/')) {
        try {
            const id = parseInt(req.url.split('/')[2]);
            
            const clientes = await leerClientes();
            const clienteIndex = clientes.findIndex(c => c.id === id);
            
            if (clienteIndex === -1) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cliente no encontrado' }));
                return;
            }
            
            const clienteEliminado = clientes[clienteIndex];
            clientes.splice(clienteIndex, 1);
            await guardarClientes(clientes);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cliente y todas sus cuentas eliminados',
                clienteEliminado: clienteEliminado
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // 8. ELIMINAR CUENTA RUT DE CLIENTE
    // ============================================
    else if (req.method === 'DELETE' && req.url.startsWith('/clientes/') && req.url.includes('/cuenta-rut')) {
        try {
            const id = parseInt(req.url.split('/')[2]);
            
            const clientes = await leerClientes();
            const cliente = clientes.find(c => c.id === id);
            
            if (!cliente) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cliente no encontrado' }));
                return;
            }
            
            if (cliente.cuentaRut === null) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'El cliente no tiene Cuenta Rut' }));
                return;
            }
            
            // Verificar que tenga al menos una cuenta de ahorro
            if (cliente.cuentasAhorro.length === 0) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    exito: false,
                    mensaje: 'No se puede eliminar. El cliente debe tener al menos una cuenta'
                }));
                return;
            }
            
            cliente.cuentaRut = null;
            await guardarClientes(clientes);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cuenta Rut eliminada',
                cliente: cliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // 9. ELIMINAR CUENTA AHORRO DE CLIENTE
    // ============================================
    else if (req.method === 'DELETE' && req.url.startsWith('/clientes/') && req.url.includes('/cuenta-ahorro/')) {
        try {
            const partes = req.url.split('/');
            const clienteId = parseInt(partes[2]);
            const numeroCuenta = partes[4];
            
            const clientes = await leerClientes();
            const cliente = clientes.find(c => c.id === clienteId);
            
            if (!cliente) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cliente no encontrado' }));
                return;
            }
            
            const cuentaIndex = cliente.cuentasAhorro.findIndex(c => c.numero === numeroCuenta);
            
            if (cuentaIndex === -1) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ exito: false, mensaje: 'Cuenta de Ahorro no encontrada' }));
                return;
            }
            
            // Verificar que después de eliminar tenga al menos una cuenta
            if (cliente.cuentasAhorro.length === 1 && cliente.cuentaRut === null) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    exito: false,
                    mensaje: 'No se puede eliminar. El cliente debe tener al menos una cuenta'
                }));
                return;
            }
            
            cliente.cuentasAhorro.splice(cuentaIndex, 1);
            await guardarClientes(clientes);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                exito: true,
                mensaje: 'Cuenta de Ahorro eliminada',
                cliente: cliente
            }));
            
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ exito: false, mensaje: 'Error' }));
        }
    }
    
    // ============================================
    // MÉTODO NO PERMITIDO
    // ============================================
    else {
        res.writeHead(405, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ exito: false, mensaje: 'Método o ruta no permitida' }));
    }
});

// ============================================
// INICIAR SERVIDOR
// ============================================

servidor.listen(PORT, () => {
    console.log('\n🏦 Servidor BancoEstado corriendo!');
    console.log(`📍 http://localhost:${PORT}`);
    console.log('\n📋 Endpoints disponibles:');
    console.log('   GET    /clientes');
    console.log('   GET    /clientes/con-cuenta-rut');
    console.log('   POST   /clientes/nuevo-con-rut');
    console.log('   POST   /clientes/nuevo-con-ahorro');
    console.log('   POST   /clientes/agregar-cuenta-rut');
    console.log('   POST   /clientes/agregar-cuenta-ahorro');
    console.log('   DELETE /clientes/{id}');
    console.log('   DELETE /clientes/{id}/cuenta-rut');
    console.log('   DELETE /clientes/{id}/cuenta-ahorro/{numero}');
    console.log('\n💡 Para detener: Ctrl + C\n');
});

// Verificar archivo
if (!fsSync.existsSync(ARCHIVO_CLIENTES)) {
    console.log('⚠️  El archivo clientes.json no existe.');
}
