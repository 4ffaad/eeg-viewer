"""Synthetic, opt-in prepared waveform latency and process peak-memory check."""
import base64,json,os,resource,time,statistics,sys
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import numpy as np
import pyedflib
from backend.app.services.storage_service import SessionStorage
from backend.app.services.signal_service import _source_preview, _filter_review_signal
from backend.app.services.waveform_service import prepare_waveform,read_prepared_waveform
def _original_display_filter(payload: dict) -> bool:
    """Filter calibrated, native-rate source channels without bridging gaps."""

    filtered_any = False
    shared_times = np.asarray(payload.get("time_seconds", []), dtype=np.float64)
    for channel in payload.get("channels", []):
        rate = float(channel.get("sampling_rate", payload.get("sampling_rate", 0)))
        samples = np.asarray(channel.get("samples", []), dtype=np.float64)
        times = np.asarray(channel.get("time_seconds", shared_times), dtype=np.float64)
        if rate <= 140 or len(samples) != len(times) or len(samples) < 32:
            continue
        sample_period = 1.0 / rate
        breaks = np.flatnonzero(np.diff(times) > sample_period * 1.5) + 1
        boundaries = np.concatenate(([0], breaks, [len(samples)]))
        for begin, end in zip(boundaries[:-1], boundaries[1:], strict=True):
            if end - begin < 32:
                continue
            segment_times = times[begin:end]
            if len(segment_times) > 1 and not np.allclose(
                np.diff(segment_times), sample_period, rtol=0.05, atol=1e-7
            ):
                continue
            samples[begin:end] = _filter_review_signal(samples[begin:end], rate)
            filtered_any = True
        channel["samples"] = samples.astype(float).tolist()
    return filtered_any


def main():
    os.environ['MDS01_STORAGE_KEY']=base64.b64encode(b'k'*32).decode();os.environ['APP_ENV']='development'
    with TemporaryDirectory() as tmp:
     p=Path(tmp);source=p/'source.edf';rate=256;duration=1800
     w=pyedflib.EdfWriter(str(source),18,file_type=pyedflib.FILETYPE_EDFPLUS)
     w.setSignalHeaders([{'label':f'CH{i}','dimension':'uV','sample_frequency':rate,'physical_min':-100,'physical_max':100,'digital_min':-32768,'digital_max':32767,'transducer':'','prefilter':''} for i in range(18)])
     samples=[np.sin(np.arange(duration*rate)*(.1+i*.001))*40 for i in range(18)]
     w.writeSamples(samples);w.close();del samples
     st=SessionStorage(root=p/'sessions');se=SimpleNamespace(session_id='SES-BENCHMARK',owner_user_id=1)
     copy=p/'copy.edf';copy.write_bytes(source.read_bytes())
     rec=SimpleNamespace(record_id='REC-BENCHMARK',duration_seconds=duration,waveform_state='not_prepared',waveform_manifest_path=None,original_artifact_path=str(st.store_encrypted_artifact(se.session_id,copy,'REC-BENCHMARK.source.edf')))
     t=time.perf_counter();assert prepare_waveform(MagicMock(),se,rec,st);prep=time.perf_counter()-t
     old=[];new=[];fallback=[];max_error=0
     for start in [0,24,480,900,1740,123.5,350.25,1200,1600]:
      with patch("backend.app.services.signal_service._apply_source_display_filter", _original_display_filter):
       t=time.perf_counter();a=_source_preview(se,rec,st,start,12,10000);old.append(time.perf_counter()-t)
      t=time.perf_counter();_source_preview(se,rec,st,start,12,10000);fallback.append(time.perf_counter()-t)
      t=time.perf_counter();b=read_prepared_waveform(se,rec,st,start,12,10000);new.append(time.perf_counter()-t)
      for ca,cb in zip(a['channels'],b['channels']):max_error=max(max_error,float(np.max(np.abs(np.asarray(ca['samples'])-np.asarray(cb['samples'])))))
     assert max_error <= 1e-15
     assert not list((st.root/se.session_id/'work').glob('*'))
     print(json.dumps({'source_bytes':source.stat().st_size,'duration_seconds':duration,'channels':18,'preparation_seconds':prep,'median_original_ms':statistics.median(old)*1000,'median_prepared_ms':statistics.median(new)*1000,'speedup':statistics.median(old)/statistics.median(new),'median_improved_fallback_ms':statistics.median(fallback)*1000,'max_sample_error_volts':max_error,'peak_rss_bytes':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*(1 if sys.platform=='darwin' else 1024),'prepared_bytes':sum(x.stat().st_size for x in (st.root/se.session_id/'retained').glob('*.waveform-*'))},indent=2))

if __name__ == "__main__":
    main()
