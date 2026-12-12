export async function onRequestGet({ env }) {
  const configured = Boolean(
    String(env.CVOICE_API_KEY || env.ELEVENLABS_API_KEY || '').trim()
  );
  return Response.json({
    defaultProvider: 'cvoice',
    providers: {
      cvoice: {
        configured,
        alignmentVerified: false,
      },
    },
    maxFileBytes: 20971520,
  });
}
