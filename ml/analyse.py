import pandas as pd

# Load dataset
df = pd.read_csv(r"C:\Users\priya\Desktop\eirene 2.0\ml\PPD_dataset_v3.csv")

print("\nDATASET OVERVIEW")

print("Rows:", df.shape[0])
print("Columns:", df.shape[1])

print("\nColumn names:")
for column in df.columns:
    print("-", column)

print("\n FIRST 5 ROWS")
print(df.head())

print("\nMISSING VALUES")
missing = df.isnull().sum()

print(
    missing[missing > 0]
    .sort_values(ascending=False)
)

print("\n DATA TYPES")
print(df.dtypes)

print("\n DUPLICATES ")
print("Duplicate rows:", df.duplicated().sum())