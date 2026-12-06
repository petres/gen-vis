# the parquet files of tests/review2-types.test.js, written by pyarrow (a
# writer of its own, as the files of pandas, polars and duckdb are):
# pixi exec --spec python=3.13 --spec pyarrow --spec numpy python -I fixtures.py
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

# floats of 16 bits, decimals of 18 digits whose unscaled integer is beyond
# 2**53 (as integers and as bytes), structs of a single field of a type
# (tests/review3-data.test.js); numpy for the floats of 16 bits:
# pixi exec --spec python=3.13 --spec pyarrow --spec numpy python -I fixtures.py
import decimal
import numpy as np
D = decimal.Decimal
big = [D('90071992547409.93'), D('-90071992547409.93'), D('0.05'), None]
pq.write_table(pa.table({
    'half': pa.array(np.array([22.16, 0.1, -1.1, 0], dtype=np.float16), mask=np.array([False, False, False, True])),
    'dec': pa.array(big, pa.decimal128(18, 2)),
    'day': pa.array([{'d': dt.date(2024, 6, 1)}, None, {'d': None}, {'d': dt.date(2020, 2, 29)}], pa.struct([('d', pa.date32())])),
    'amount': pa.array([{'a': D('22.1637')}, None, {'a': D('-0.0001')}, {'a': D('1')}], pa.struct([('a', pa.decimal128(9, 4))])),
    'days': pa.array([[{'d': dt.date(2024, 6, 1)}], None, [], [{'d': None}]], pa.list_(pa.struct([('d', pa.date32())]))),
    'nested': pa.array([[[D('0.1')], []], None, [None], [[None, D('-1')]]], pa.list_(pa.list_(pa.decimal128(9, 4)))),
}), 'values.parquet', store_decimal_as_integer=True)
# the same decimals as bytes (more than 18 digits are never integers)
pq.write_table(pa.table({'dec': pa.array(big, pa.decimal128(20, 2))}), 'bytes.parquet')
