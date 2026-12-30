"""Generación de los "sonidos" de Chatterbox (T3) con MLX, el sistema de Apple para sus chips.

Usa los mismos pesos ya instalados (incluida la versión latina) y el mismo muestreo que Chatterbox,
pero cada paso cuesta mucho menos que en PyTorch: MLX arma y manda el trabajo a la placa de una vez,
en vez de operación por operación. El resto (preparar la voz y convertir los sonidos en audio, S3Gen)
sigue en PyTorch.
"""

import mlx.core as mx
import numpy as np
import torch

MAX_LEN = 1536  # condicionamiento + texto + hasta 1000 sonidos (~40 s de voz por frase)


class Interrupted(Exception):
    """Se abandonó una frase de fondo porque llegó un pedido para escuchar ya."""


def _mx(t, dtype):
    return mx.array(t.detach().to("cpu", torch.float32).numpy()).astype(dtype)


class MlxT3:
    def __init__(self, t3, dtype=mx.float16):
        tf, cfg = t3.tfmr, t3.cfg
        self.t3, self.dtype = t3, dtype
        self.H, self.D, self.C, self.eps = cfg.num_attention_heads, cfg.head_dim, cfg.hidden_size, cfg.rms_norm_eps
        self.layers = []
        for layer in tf.layers:
            a, mlp = layer.self_attn, layer.mlp
            self.layers.append((
                _mx(layer.input_layernorm.weight, dtype),
                _mx(torch.cat([a.q_proj.weight, a.k_proj.weight, a.v_proj.weight]).T, dtype),
                _mx(a.o_proj.weight.T, dtype),
                _mx(layer.post_attention_layernorm.weight, dtype),
                _mx(torch.cat([mlp.gate_proj.weight, mlp.up_proj.weight]).T, dtype),
                _mx(mlp.down_proj.weight.T, dtype),
            ))
        self.norm = _mx(tf.norm.weight, dtype)
        with torch.no_grad():
            pos = torch.arange(MAX_LEN, device=t3.device)[None]
            cos, sin = tf.rotary_emb(torch.zeros(1, device=t3.device, dtype=torch.float32), pos)
        self.cos, self.sin = _mx(cos[0], dtype), _mx(sin[0], dtype)  # (MAX_LEN, D), rope llama3 ya aplicado
        self.emb = _mx(t3.speech_emb.weight, dtype)
        self.pos_emb = _mx(t3.speech_pos_emb.emb.weight, dtype)
        self.head = _mx(t3.speech_head.weight.T, dtype)
        self.head_b = _mx(t3.speech_head.bias, mx.float32) if t3.speech_head.bias is not None else None
        self.start, self.stop = t3.hp.start_speech_token, t3.hp.stop_speech_token
        self.interrupt = None  # función que dice si hay que soltar la frase actual
        self.V = self.head.shape[1]
        shape = (2, self.H, MAX_LEN, self.D)
        self.k = [mx.zeros(shape, dtype) for _ in self.layers]
        self.v = [mx.zeros(shape, dtype) for _ in self.layers]
        mx.eval(self.layers, self.norm, self.cos, self.sin, self.emb, self.pos_emb, self.head, self.k, self.v)

    def release_original(self):
        """Los pesos del transformador ya están en MLX: libera la copia de PyTorch (≈2 GB)."""
        self.t3.tfmr.layers = torch.nn.ModuleList()
        if torch.backends.mps.is_available():
            torch.mps.empty_cache()

    def _rope(self, x, cos, sin):
        h = self.D // 2
        return x * cos + mx.concatenate([-x[..., h:], x[..., :h]], axis=-1) * sin

    def _forward(self, x, offset):
        """x: (2, S, C) desde la posición `offset`. Devuelve el último estado (2, S, C) normalizado."""
        B, S, C = x.shape
        H, D = self.H, self.D
        end = offset + S
        cos, sin = self.cos[offset:end], self.sin[offset:end]
        mask = "causal" if S > 1 else None
        for i, (n1, qkv, o, n2, gu, down) in enumerate(self.layers):
            h = mx.fast.rms_norm(x, n1, self.eps)
            q, k, v = (h @ qkv).reshape(B, S, 3, H, D).transpose(2, 0, 3, 1, 4)
            q, k = self._rope(q, cos, sin), self._rope(k, cos, sin)
            self.k[i][:, :, offset:end, :] = k
            self.v[i][:, :, offset:end, :] = v
            att = mx.fast.scaled_dot_product_attention(
                q, self.k[i][:, :, :end, :], self.v[i][:, :, :end, :], scale=D ** -0.5, mask=mask)
            x = x + att.transpose(0, 2, 1, 3).reshape(B, S, C) @ o
            g, u = mx.split(mx.fast.rms_norm(x, n2, self.eps) @ gu, 2, axis=-1)
            x = x + (mx.sigmoid(g) * g * u) @ down
        return mx.fast.rms_norm(x, self.norm, self.eps)

    def _logits(self, h):
        lg = (h[:, -1, :] @ self.head).astype(mx.float32)
        return lg + self.head_b if self.head_b is not None else lg

    @torch.inference_mode()
    def inference(self, *, t3_cond, text_tokens, max_new_tokens=1000, temperature=0.8, cfg_weight=0.5,
                  repetition_penalty=1.2, min_p=0.05, top_p=1.0, **_):
        """Igual que T3.inference de Chatterbox (CFG, penalización de repetición, temperatura, min_p)."""
        t3 = self.t3
        text_tokens = torch.atleast_2d(text_tokens).to(dtype=torch.long, device=t3.device)
        init = self.start * torch.ones_like(text_tokens[:, :1])
        embeds, _ = t3.prepare_input_embeds(t3_cond=t3_cond, text_tokens=text_tokens, speech_tokens=init, cfg_weight=cfg_weight)
        x = _mx(embeds, self.dtype)
        bos = self.emb[self.start] + self.pos_emb[0]
        x = mx.concatenate([x, mx.broadcast_to(bos, (2, 1, self.C))], axis=1)
        L = x.shape[1]
        max_new_tokens = min(max_new_tokens, MAX_LEN - L)

        vocab = mx.arange(self.V)
        seen = vocab == self.start
        penalty = float(repetition_penalty)
        h = self._forward(x, 0)[:, -1:, :]
        out = []
        for i in range(max_new_tokens):
            lg = self._logits(h)
            lg = lg[0] + cfg_weight * (lg[0] - lg[1])
            lg = mx.where(seen, mx.where(lg > 0, lg / penalty, lg * penalty), lg)
            if temperature != 1.0:
                lg = lg / temperature
            if min_p > 0:
                probs = mx.softmax(lg, axis=-1)
                lg = mx.where(probs < min_p * probs.max(), -mx.inf, lg)
            tok = mx.random.categorical(lg)
            seen = seen | (vocab == tok)
            e = (self.emb[tok] + self.pos_emb[i + 1])[None, None, :]
            h = self._forward(mx.broadcast_to(e, (2, 1, self.C)), L + i)
            mx.async_eval(h, tok, seen)  # la placa ya arranca el paso siguiente mientras miramos este
            t = tok.item()
            if self.interrupt is not None and i % 8 == 0 and self.interrupt():
                raise Interrupted
            out.append(t)
            if t == self.stop:
                break
        return torch.tensor([out], dtype=torch.long, device=t3.device)
