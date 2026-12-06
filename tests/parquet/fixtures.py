# the parquet files of tests/review2-types.test.js, written by pyarrow (a
# writer of its own, as the files of pandas, polars and duckdb are):
# pixi exec --spec python=3.13 --spec pyarrow python -I fixtures.py
import datetime as dt
import pyarrow as pa
import pyarrow.parquet as pq

# a chart's rows with columns no dim names, e.g. a label of a text mark
pq.write_table(pa.table({
    'year': pa.array([2020, 2021, 2020, 2021], pa.int32()),
    'value': pa.array([1.0, 2.0, 3.0, 4.0]),
    'label': pa.array(['A', 'B', 'C', 'D']),
    'land': pa.array(['W', 'W', 'T', 'T']).dictionary_encode(),
    'note': pa.array(['n1', 'n2', 'n3', 'n4']),
    'unused': pa.array([0, 0, 0, 0], pa.int8()),
}), 'columns.parquet')

# times of the day, null lists and structs
pq.write_table(pa.table({
    'ms': pa.array([dt.time(13, 0, 1), None, dt.time(0, 0, 0, 250000)], pa.time32('ms')),
    'us': pa.array([dt.time(13, 0, 1, 5), None, dt.time(23, 59, 59)], pa.time64('us')),
    'ns': pa.array([dt.time(13, 0, 1, 5), None, dt.time(0, 0)], pa.time64('ns')),
    's': pa.array([dt.time(13, 0, 1), None, dt.time(0, 0)], pa.time32('s')),
    'list': pa.array([[1, 2], None, []], pa.list_(pa.int64())),
    'struct': pa.array([{'a': 1}, None, {'a': None}], pa.struct([('a', pa.int64())])),
}), 'types.parquet')
