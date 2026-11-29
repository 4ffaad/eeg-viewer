"""Shared, read-only EDF loading helpers."""

import os
from pathlib import Path

import numpy as np
import pyedflib

from backend.app.eeg.contracts import EEGInputContractError, require_model_sampling_rate


# Upper bound on samples summed over every EDF channel. Reading holds them as
# float64 and the later bipolar montage and model windows add roughly twice
# that again, so 2**27 samples peak near 3 GiB, below the 4 GiB backend limit.
# At 256 Hz this is about 7 hours of 19-channel EEG. Raise it with memory.
MAX_EDF_TOTAL_SAMPLES = int(os.getenv("MDS01_MAX_EDF_TOTAL_SAMPLES", str(2**27)))
if MAX_EDF_TOTAL_SAMPLES <= 0:
    raise RuntimeError("MDS01_MAX_EDF_TOTAL_SAMPLES must be positive.")
EDF_TOO_LARGE_MESSAGE = "EDF recording is longer than this service can analyse; split it into shorter files."


def require_edf_sample_budget(sample_counts: object) -> int:
    """Reject an EDF whose declared samples exceed the memory budget.

    Runs on header values only, before any signal data is allocated.
    """

    counts = np.asarray(sample_counts, dtype=np.int64)
    if counts.ndim != 1 or counts.size == 0 or np.any(counts < 0):
        raise EEGInputContractError("EDF sampling information is invalid.")
    total = int(counts.sum())
    if total > MAX_EDF_TOTAL_SAMPLES:
        raise EEGInputContractError(EDF_TOO_LARGE_MESSAGE)
    return total


def reject_discontinuous_edf(edf_path: str | Path) -> None:
    """Reject EDF+D/BDF+D before a reader can flatten acquisition gaps."""

    with Path(edf_path).open("rb") as source:
        fixed_header = source.read(256)
    if len(fixed_header) == 256 and fixed_header[192:197].upper() in {b"EDF+D", b"BDF+D"}:
        raise EEGInputContractError(
            "Discontinuous EDF+ recordings are not supported; segment-aware windowing is required."
        )


def validated_edf_sampling_rate(frequencies: object) -> int:
    """Validate uniform EDF channel rates against the model's exact input rate."""

    rates = np.asarray(frequencies, dtype=np.float64)
    if rates.ndim != 1 or rates.size == 0 or not np.isfinite(rates).all() or np.any(rates <= 0):
        raise EEGInputContractError("EDF sampling information is invalid.")
    if np.any(rates != rates[0]):
        raise EEGInputContractError("EDF channels must use one sampling rate.")
    return require_model_sampling_rate(float(rates[0]), "EDF")


def read_uniform_edf(edf_path: str | Path) -> tuple[np.ndarray, int, list[str]]:
    """Read an EDF whose channels use one sampling frequency.

    The preprocessing pipeline operates on a rectangular
    ``(channels, samples)`` array, so mixed-rate EDFs are rejected instead of
    silently resampling or truncating channels.
    """
    reject_discontinuous_edf(edf_path)
    reader = pyedflib.EdfReader(str(edf_path))
    try:
        frequencies = reader.getSampleFrequencies()
        sampling_rate = validated_edf_sampling_rate(frequencies)

        sample_counts = reader.getNSamples()
        if len(set(sample_counts.tolist())) != 1:
            raise ValueError("Channels have different sample counts.")
        require_edf_sample_budget(sample_counts)

        # Fill one preallocated array so channels are not held twice.
        signals = np.empty((reader.signals_in_file, int(sample_counts[0])), dtype=np.float64)
        for channel in range(reader.signals_in_file):
            signals[channel] = reader.readSignal(channel)
        return signals, sampling_rate, reader.getSignalLabels()
    finally:
        reader.close()
