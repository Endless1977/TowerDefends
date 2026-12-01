// TowerDefends — online spelen via PeerJS (WebRTC). De host is de baas: hij draait de simulatie.
(function (root) {
  const PREFIX = 'towerdefends-endless-';
  const Net = {
    peer: null, conns: [], hostConn: null, role: 'solo',
    onMsg: null, onLeave: null, onHostLost: null,

    makeCode() {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let s = '';
      for (let i = 0; i < 5; i++) s += abc[(Math.random() * abc.length) | 0];
      return s;
    },

    host(code, cb) {
      this.close();
      this.role = 'host';
      this.peer = new Peer(PREFIX + code, { debug: 1 });
      this.peer.on('open', () => cb(null));
      this.peer.on('error', (e) => cb(e));
      this.peer.on('connection', (conn) => {
        conn.on('open', () => { this.conns.push(conn); });
        conn.on('data', (d) => this.onMsg && this.onMsg(conn, d));
        conn.on('close', () => {
          this.conns = this.conns.filter((c) => c !== conn);
          this.onLeave && this.onLeave(conn.peer);
        });
        conn.on('error', () => {});
      });
    },

    join(code, cb) {
      this.close();
      this.role = 'client';
      this.peer = new Peer({ debug: 1 });
      let done = false;
      const fail = (e) => { if (!done) { done = true; cb(e); } };
      this.peer.on('error', fail);
      this.peer.on('open', () => {
        const c = this.peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
        c.on('open', () => { this.hostConn = c; done = true; cb(null); });
        c.on('data', (d) => this.onMsg && this.onMsg(c, d));
        c.on('close', () => this.onHostLost && this.onHostLost());
        c.on('error', fail);
        setTimeout(() => fail(new Error('Geen host gevonden met code ' + code)), 12000);
      });
    },

    myId() { return this.role === 'client' && this.peer ? this.peer.id : 'host'; },
    send(msg) { if (this.hostConn && this.hostConn.open) this.hostConn.send(msg); },
    sendTo(conn, msg) { if (conn && conn.open) conn.send(msg); },
    broadcast(msg) { this.conns.forEach((c) => { if (c.open) c.send(msg); }); },
    connById(id) { return this.conns.find((c) => c.peer === id); },

    close() {
      try { this.conns.forEach((c) => c.close()); } catch (e) {}
      try { if (this.hostConn) this.hostConn.close(); } catch (e) {}
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.peer = null; this.conns = []; this.hostConn = null; this.role = 'solo';
    },
  };
  root.Net = Net;
})(window);
